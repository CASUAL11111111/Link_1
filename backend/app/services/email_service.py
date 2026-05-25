import smtplib
import random
import string
import datetime
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from sqlalchemy import select, delete

from app.core.config import settings
from app.database import async_session
from app.models.verification_code import VerificationCode

BASE_STYLE = "font-family: Arial, 'PingFang SC', 'Microsoft YaHei', sans-serif; max-width: 480px; margin: 0 auto;"


def generate_code(length: int = 6) -> str:
    return "".join(random.choices(string.digits, k=length))


async def send_verification_email(to_email: str, purpose: str = "register") -> str:
    code = generate_code()
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(minutes=10)

    async with async_session() as session:
        await session.execute(
            delete(VerificationCode).where(
                VerificationCode.email == to_email,
                VerificationCode.purpose == purpose,
            )
        )

        vc = VerificationCode(
            email=to_email,
            code=code,
            purpose=purpose,
            expires_at=expires_at,
        )
        session.add(vc)
        await session.commit()

    if settings.QQ_EMAIL_SENDER and settings.QQ_EMAIL_AUTH_CODE:
        try:
            if purpose == "register":
                _send_register_code_email(to_email, code)
            elif purpose == "login":
                _send_login_code_email(to_email, code)
            else:
                _send_register_code_email(to_email, code)
            print(f"[邮件] 验证码已发送至 {to_email}")
            return code
        except Exception as e:
            print(f"[邮件] 发送失败: {e}")
            print(f"[开发模式] 验证码 [{purpose}] {to_email}: {code}")
            return code

    print(f"[开发模式] 验证码 [{purpose}] {to_email}: {code}")
    return code


async def get_latest_code(email: str, purpose: str = "register") -> str | None:
    async with async_session() as session:
        result = await session.execute(
            select(VerificationCode).where(
                VerificationCode.email == email,
                VerificationCode.purpose == purpose,
                VerificationCode.used == False,
            ).order_by(VerificationCode.created_at.desc())
        )
        vc = result.scalar_one_or_none()
        if vc is None:
            return None
        if datetime.datetime.utcnow() > vc.expires_at:
            return None
        return vc.code


def send_ai_message_email(to_email: str, content: str):
    html = _build_ai_message_html(to_email, content)
    _send_raw_email(to_email, "Link · AI 对话内容", html)


def _send_register_code_email(to_email: str, code: str):
    html = _build_register_code_html(code)
    _send_raw_email(to_email, "Link · 注册验证码", html)


def _send_login_code_email(to_email: str, code: str):
    html = _build_login_code_html(code)
    _send_raw_email(to_email, "Link · 登录验证码", html)


def _send_raw_email(to_email: str, subject: str, html: str):
    msg = MIMEMultipart()
    msg["From"] = settings.QQ_EMAIL_SENDER
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.attach(MIMEText(html, "html", "utf-8"))

    server = smtplib.SMTP_SSL("smtp.qq.com", 465)
    server.login(settings.QQ_EMAIL_SENDER, settings.QQ_EMAIL_AUTH_CODE)
    server.sendmail(settings.QQ_EMAIL_SENDER, to_email, msg.as_string())
    server.quit()


def _gradient_header(title: str) -> str:
    return f"""
    <div style="{BASE_STYLE}">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px 20px; text-align: center;">
            <h1 style="color: #fff; font-size: 30px; margin: 0; letter-spacing: 2px;">🔗 Link</h1>
            <p style="color: rgba(255,255,255,0.85); font-size: 14px; margin: 6px 0 0 0;">个人生活智能助手</p>
            <p style="color: rgba(255,255,255,0.7); font-size: 13px; margin: 16px 0 0 0;">{title}</p>
        </div>
    """


def _email_footer() -> str:
    return """
        <div style="padding: 16px 20px; text-align: center; color: #999; font-size: 11px; line-height: 1.6;">
            <p style="margin: 0;">此邮件由 Link 智能助手自动发送</p>
            <p style="margin: 4px 0 0 0;">如非本人操作，请忽略此邮件</p>
        </div>
    </div>
    """


def _build_register_code_html(code: str) -> str:
    return f"""
    {_gradient_header("注册验证码")}
        <div style="background: #fff; padding: 24px 20px;">
            <p style="color: #333; font-size: 15px; margin: 0; text-align: center;">感谢你注册 Link！</p>
            <p style="color: #888; font-size: 13px; margin: 8px 0 0 0; text-align: center;">请输入以下验证码完成注册：</p>
            <div style="background: #f7f8fc; padding: 18px; margin: 20px 0; text-align: center; border-radius: 8px; border: 1px dashed #d0d5e0;">
                <span style="font-family: 'SF Mono', 'Consolas', 'Courier New', monospace; font-size: 34px; font-weight: bold; color: #667eea; letter-spacing: 10px;">{code}</span>
            </div>
            <div style="background: #fff8e1; border-left: 3px solid #ffb300; padding: 10px 14px; border-radius: 4px;">
                <p style="color: #8d6e00; font-size: 12px; margin: 0;">
                    ⏰ 验证码有效期 <strong>10 分钟</strong>，请尽快完成注册<br/>
                    🔒 请勿将验证码泄露给任何人
                </p>
            </div>
        </div>
    {_email_footer()}
    """


def _build_login_code_html(code: str) -> str:
    return f"""
    {_gradient_header("登录验证码")}
        <div style="background: #fff; padding: 24px 20px;">
            <p style="color: #333; font-size: 15px; margin: 0; text-align: center;">你正在登录 Link</p>
            <p style="color: #888; font-size: 13px; margin: 8px 0 0 0; text-align: center;">请输入以下验证码完成登录：</p>
            <div style="background: #f7f8fc; padding: 18px; margin: 20px 0; text-align: center; border-radius: 8px; border: 1px dashed #d0d5e0;">
                <span style="font-family: 'SF Mono', 'Consolas', 'Courier New', monospace; font-size: 34px; font-weight: bold; color: #667eea; letter-spacing: 10px;">{code}</span>
            </div>
            <div style="background: #e3f2fd; border-left: 3px solid #2196f3; padding: 10px 14px; border-radius: 4px;">
                <p style="color: #1565c0; font-size: 12px; margin: 0;">
                    ⏰ 验证码有效期 <strong>10 分钟</strong>，请尽快使用<br/>
                    🔒 如非本人操作，请忽略此邮件
                </p>
            </div>
        </div>
    {_email_footer()}
    """


def _build_ai_message_html(to_email: str, content: str) -> str:
    safe_content = content.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
    truncated = safe_content[:8000]
    if len(content) > 8000:
        truncated += "<br/><br/>...[内容过长，已截断]"

    return f"""
    {_gradient_header("AI 对话内容")}
        <div style="background: #fff; padding: 24px 20px;">
            <p style="color: #333; font-size: 15px; margin: 0;">以下是 Link 为你生成的对话内容：</p>
            <div style="background: #f7f8fc; padding: 18px; margin: 16px 0; border-radius: 8px; line-height: 1.8; color: #333; font-size: 14px; white-space: pre-wrap; word-break: break-word;">
                {truncated}
            </div>
            <div style="background: #e8f5e9; border-left: 3px solid #4caf50; padding: 10px 14px; border-radius: 4px;">
                <p style="color: #2e7d32; font-size: 12px; margin: 0;">
                    📬 内容由 Link 智能助手生成并发送至 {to_email}<br/>
                    💡 如需更多信息，请继续与 Link 对话
                </p>
            </div>
        </div>
    {_email_footer()}
    """


async def verify_code(email: str, code: str, purpose: str = "register") -> bool:
    async with async_session() as session:
        result = await session.execute(
            select(VerificationCode).where(
                VerificationCode.email == email,
                VerificationCode.code == code,
                VerificationCode.purpose == purpose,
                VerificationCode.used == False,
            )
        )
        vc = result.scalar_one_or_none()
        if vc is None:
            return False
        if datetime.datetime.utcnow() > vc.expires_at:
            return False
        vc.used = True
        await session.commit()
        return True
