from langchain_core.tools import tool as langchain_tool

HDFS_URL = "http://192.168.20.100:9870"
HDFS_USER = "wwx"

HIVE_HOST = "192.168.20.100"
HIVE_PORT = 10000
HIVE_USER = "wwx"

MYSQL_HOST = "192.168.20.100"
MYSQL_PORT = 3306
MYSQL_USER = "root"
MYSQL_PASSWORD = "Hive@123"
MYSQL_DATABASE = "marketsales"


@langchain_tool
def hdfs_list_directory(path: str = "/") -> str:
    """列出 HDFS 指定路径下的文件和目录。适用场景：用户询问 HDFS 某个目录下有什么文件。

    Args:
        path: HDFS 路径，默认为根目录 "/"

    Returns:
        目录下的文件和子目录列表。
    """
    try:
        from hdfs import InsecureClient
        client = InsecureClient(HDFS_URL, user=HDFS_USER)
        items = client.list(path, status=True)
        if not items:
            return f"路径 '{path}' 下为空。"
        result = f"HDFS 路径 '{path}' 下的内容：\n"
        for name, info in items:
            item_type = info.get("type", "UNKNOWN")
            length = info.get("length", 0)
            if item_type == "DIRECTORY":
                result += f"  📁 {name}/\n"
            else:
                size_str = f"{length:,} B" if length < 1024 else f"{length/1024:,.1f} KB" if length < 1024*1024 else f"{length/1024/1024:,.1f} MB"
                result += f"  📄 {name} ({size_str})\n"
        return result
    except Exception as e:
        return f"HDFS 操作失败：{str(e)}"


@langchain_tool
def hdfs_walk(path: str = "/") -> str:
    """递归遍历 HDFS 指定路径下的所有文件和目录。适用场景：用户需要查看 HDFS 完整目录结构。

    Args:
        path: HDFS 路径

    Returns:
        完整的目录树结构。
    """
    try:
        from hdfs import InsecureClient
        client = InsecureClient(HDFS_URL, user=HDFS_USER)
        result = f"HDFS 目录树（从 '{path}' 开始）：\n"
        for dir_path, dirs, files in client.walk(path):
            result += f"\n📁 {dir_path}/\n"
            for f in files:
                result += f"    📄 {f}\n"
            if not dirs and not files:
                result += "    (空)\n"
        return result
    except Exception as e:
        return f"HDFS 操作失败：{str(e)}"


@langchain_tool
def hdfs_read_file(path: str, lines: int = 100) -> str:
    """读取 HDFS 文件内容。适用场景：用户需要查看 HDFS 文件中的数据。

    Args:
        path: HDFS 文件路径
        lines: 读取的行数，默认 100 行

    Returns:
        文件内容。
    """
    try:
        from hdfs import InsecureClient
        client = InsecureClient(HDFS_URL, user=HDFS_USER)
        with client.read(path, encoding="utf-8") as reader:
            content_lines = []
            for i, line in enumerate(reader):
                if i >= lines:
                    content_lines.append(f"... (仅显示前 {lines} 行，文件还有更多内容)")
                    break
                content_lines.append(line.rstrip("\n"))
            return "\n".join(content_lines)
    except Exception as e:
        return f"HDFS 文件读取失败：{str(e)}"


@langchain_tool
def hdfs_get_status(path: str) -> str:
    """获取 HDFS 文件或目录的详细状态信息。适用场景：用户询问某个 HDFS 文件的大小、权限等。

    Args:
        path: HDFS 路径

    Returns:
        文件/目录状态信息。
    """
    try:
        from hdfs import InsecureClient
        client = InsecureClient(HDFS_URL, user=HDFS_USER)
        status = client.status(path)
        info_lines = [f"HDFS 路径 '{path}' 状态信息："]
        for key, value in status.items():
            info_lines.append(f"  {key}: {value}")
        return "\n".join(info_lines)
    except Exception as e:
        return f"HDFS 状态查询失败：{str(e)}"


@langchain_tool
def hive_show_databases() -> str:
    """列出 Hive 中所有的数据库。适用场景：用户询问 Hive 中有哪些数据库。

    Returns:
        数据库列表。
    """
    try:
        from impala.dbapi import connect
        conn = connect(host=HIVE_HOST, port=HIVE_PORT, user=HIVE_USER, auth_mechanism="PLAIN")
        cursor = conn.cursor()
        cursor.execute("SHOW DATABASES")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return "Hive 中没有数据库。"
        result = "Hive 数据库列表：\n"
        for row in rows:
            result += f"  📁 {row[0]}\n"
        return result
    except Exception as e:
        return f"Hive 操作失败：{str(e)}"


@langchain_tool
def hive_show_tables(database: str = "default") -> str:
    """列出 Hive 指定数据库中的所有表。适用场景：用户询问某个 Hive 数据库下有哪些表。

    Args:
        database: 数据库名称，默认为 "default"

    Returns:
        表列表。
    """
    try:
        from impala.dbapi import connect
        conn = connect(host=HIVE_HOST, port=HIVE_PORT, user=HIVE_USER, auth_mechanism="PLAIN")
        cursor = conn.cursor()
        cursor.execute(f"USE {database}")
        cursor.execute("SHOW TABLES")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return f"Hive 数据库 '{database}' 中没有表。"
        result = f"Hive 数据库 '{database}' 中的表：\n"
        for row in rows:
            result += f"  📊 {row[0]}\n"
        return result
    except Exception as e:
        return f"Hive 操作失败：{str(e)}"


@langchain_tool
def hive_describe_table(database: str, table: str) -> str:
    """查看 Hive 表结构（字段名和类型）。适用场景：用户询问某张 Hive 表的字段信息。

    Args:
        database: 数据库名称
        table: 表名称

    Returns:
        表结构信息。
    """
    try:
        from impala.dbapi import connect
        conn = connect(host=HIVE_HOST, port=HIVE_PORT, user=HIVE_USER, auth_mechanism="PLAIN")
        cursor = conn.cursor()
        cursor.execute(f"DESCRIBE {database}.{table}")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return f"表 '{database}.{table}' 无字段信息。"
        result = f"表 '{database}.{table}' 结构：\n"
        result += f"{'字段名':<30} {'类型':<20}\n"
        result += "-" * 50 + "\n"
        for row in rows:
            result += f"{row[0]:<30} {row[1]:<20}\n"
        return result
    except Exception as e:
        return f"Hive 操作失败：{str(e)}"


@langchain_tool
def hive_query(sql: str, limit: int = 50) -> str:
    """执行 Hive SQL 查询（仅支持 SELECT 和 SHOW 语句）。适用场景：用户需要用 SQL 查询 Hive 数据。

    Args:
        sql: SQL 查询语句（仅支持 SELECT 和 SHOW）
        limit: 返回的最大行数，默认 50

    Returns:
        查询结果。
    """
    sql_upper = sql.strip().upper()
    if not sql_upper.startswith("SELECT") and not sql_upper.startswith("SHOW") and not sql_upper.startswith("DESCRIBE") and not sql_upper.startswith("DESC"):
        return "安全限制：仅支持 SELECT、SHOW、DESCRIBE 查询语句。"

    if sql_upper.startswith("SELECT") and "LIMIT" not in sql_upper:
        sql = f"{sql.strip()} LIMIT {limit}"

    try:
        from impala.dbapi import connect
        conn = connect(host=HIVE_HOST, port=HIVE_PORT, user=HIVE_USER, auth_mechanism="PLAIN")
        cursor = conn.cursor()
        cursor.execute(sql)
        columns = [desc[0] for desc in cursor.description] if cursor.description else []
        rows = cursor.fetchall()
        cursor.close()
        conn.close()

        if not columns:
            return f"查询执行成功，返回 {len(rows)} 行。\n" + "\n".join(str(r) for r in rows)

        col_widths = [max(len(str(c)), 15) for c in columns]
        result = ""
        result += " | ".join(f"{c:<{w}}" for c, w in zip(columns, col_widths)) + "\n"
        result += "-+-".join("-" * w for w in col_widths) + "\n"
        for row in rows:
            result += " | ".join(f"{str(v):<{w}}" for v, w in zip(row, col_widths)) + "\n"
        result += f"\n共 {len(rows)} 行"
        return result
    except Exception as e:
        return f"Hive 查询失败：{str(e)}"


@langchain_tool
def mysql_show_databases() -> str:
    """列出 MySQL 中所有的数据库。适用场景：用户询问 MySQL 中有哪些数据库。

    Returns:
        数据库列表。
    """
    try:
        import pymysql
        conn = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            charset="utf8mb4",
        )
        cursor = conn.cursor()
        cursor.execute("SHOW DATABASES")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return "MySQL 中没有数据库。"
        result = "MySQL 数据库列表：\n"
        for row in rows:
            result += f"  📁 {row[0]}\n"
        return result
    except Exception as e:
        return f"MySQL 操作失败：{str(e)}"


@langchain_tool
def mysql_show_tables(database: str) -> str:
    """列出 MySQL 指定数据库中的所有表。适用场景：用户询问某个 MySQL 数据库下有哪些表。

    Args:
        database: 数据库名称

    Returns:
        表列表。
    """
    try:
        import pymysql
        conn = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=database,
            charset="utf8mb4",
        )
        cursor = conn.cursor()
        cursor.execute("SHOW TABLES")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return f"MySQL 数据库 '{database}' 中没有表。"
        result = f"MySQL 数据库 '{database}' 中的表：\n"
        for row in rows:
            result += f"  📊 {row[0]}\n"
        return result
    except Exception as e:
        return f"MySQL 操作失败：{str(e)}"


@langchain_tool
def mysql_describe_table(database: str, table: str) -> str:
    """查看 MySQL 表结构。适用场景：用户询问某张 MySQL 表的字段信息。

    Args:
        database: 数据库名称
        table: 表名称

    Returns:
        表结构信息。
    """
    try:
        import pymysql
        conn = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=database,
            charset="utf8mb4",
        )
        cursor = conn.cursor()
        cursor.execute(f"DESCRIBE `{table}`")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        if not rows:
            return f"表 '{database}.{table}' 无字段信息。"
        result = f"表 '{database}.{table}' 结构：\n"
        result += f"{'字段名':<25} {'类型':<20} {'允许NULL':<10} {'键':<8} {'默认值':<12}\n"
        result += "-" * 75 + "\n"
        for row in rows:
            result += f"{row[0]:<25} {row[1]:<20} {row[2]:<10} {row[3]:<8} {str(row[4]):<12}\n"
        return result
    except Exception as e:
        return f"MySQL 操作失败：{str(e)}"


@langchain_tool
def mysql_query(database: str, sql: str, limit: int = 50) -> str:
    """执行 MySQL SQL 查询（仅支持 SELECT 和 SHOW 语句）。适用场景：用户需要用 SQL 查询 MySQL 数据。

    Args:
        database: 数据库名称
        sql: SQL 查询语句（仅支持 SELECT 和 SHOW）
        limit: 返回的最大行数，默认 50

    Returns:
        查询结果。
    """
    sql_upper = sql.strip().upper()
    if not sql_upper.startswith("SELECT") and not sql_upper.startswith("SHOW") and not sql_upper.startswith("DESCRIBE") and not sql_upper.startswith("DESC") and not sql_upper.startswith("EXPLAIN"):
        return "安全限制：仅支持 SELECT、SHOW、DESCRIBE、EXPLAIN 查询语句。"

    if sql_upper.startswith("SELECT") and "LIMIT" not in sql_upper:
        sql = f"{sql.strip()} LIMIT {limit}"

    try:
        import pymysql
        conn = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=database,
            charset="utf8mb4",
            cursorclass=pymysql.cursors.DictCursor,
        )
        cursor = conn.cursor()
        cursor.execute(sql)
        rows = cursor.fetchall()
        cursor.close()
        conn.close()

        if not rows:
            return f"查询执行成功，返回 0 行。"

        columns = list(rows[0].keys())
        col_widths = [max(len(str(c)), 10) for c in columns]
        result = ""
        result += " | ".join(f"{c:<{w}}" for c, w in zip(columns, col_widths)) + "\n"
        result += "-+-".join("-" * w for w in col_widths) + "\n"
        for row in rows:
            result += " | ".join(f"{str(v):<{w}}" for v, w in zip(row.values(), col_widths)) + "\n"
        result += f"\n共 {len(rows)} 行"
        return result
    except Exception as e:
        return f"MySQL 查询失败：{str(e)}"


def get_bigdata_tools() -> list:
    return [
        hdfs_list_directory,
        hdfs_walk,
        hdfs_read_file,
        hdfs_get_status,
        hive_show_databases,
        hive_show_tables,
        hive_describe_table,
        hive_query,
        mysql_show_databases,
        mysql_show_tables,
        mysql_describe_table,
        mysql_query,
    ]
