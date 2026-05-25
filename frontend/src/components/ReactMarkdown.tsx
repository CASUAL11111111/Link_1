import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const markdownStyles = {
  table: {
    borderCollapse: "collapse" as const,
    width: "100%",
    margin: "8px 0",
    fontSize: 13,
  },
  th: {
    border: "1px solid #d9d9d9",
    background: "#fafafa",
    padding: "6px 12px",
    textAlign: "left" as const,
    fontWeight: 600,
  },
  td: {
    border: "1px solid #d9d9d9",
    padding: "6px 12px",
  },
  code: {
    background: "#f5f5f5",
    padding: "1px 5px",
    borderRadius: 4,
    fontSize: 13,
  },
  blockquote: {
    borderLeft: "3px solid #1677ff",
    paddingLeft: 12,
    margin: "8px 0",
    color: "#666",
  },
  link: {
    color: "#1677ff",
  },
  hr: {
    border: "none",
    borderTop: "1px solid #e8e8e8",
    margin: "12px 0",
  },
  img: {
    maxWidth: "100%",
    borderRadius: 6,
  },
};

function ReactMarkdown({ content }: { content: string }) {
  return (
    <div className="markdown-body" style={{ fontSize: 14, lineHeight: 1.7 }}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div style={{ overflow: "auto" }}>
              <table style={markdownStyles.table}>{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th style={markdownStyles.th}>{children}</th>
          ),
          td: ({ children }) => (
            <td style={markdownStyles.td}>{children}</td>
          ),
          thead: ({ children }) => <thead>{children}</thead>,
          tbody: ({ children }) => <tbody>{children}</tbody>,
          tr: ({ children }) => <tr>{children}</tr>,
          code: ({ className, children, ...props }) => {
            const isInline = !className;
            if (isInline) {
              return (
                <code style={markdownStyles.code} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <pre
                style={{
                  background: "#1e1e1e",
                  color: "#d4d4d4",
                  padding: 12,
                  borderRadius: 6,
                  overflow: "auto",
                  fontSize: 13,
                  lineHeight: 1.5,
                  margin: "8px 0",
                }}
              >
                <code>{children}</code>
              </pre>
            );
          },
          blockquote: ({ children }) => (
            <blockquote style={markdownStyles.blockquote}>{children}</blockquote>
          ),
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" style={markdownStyles.link}>
              {children}
            </a>
          ),
          img: ({ src, alt }) => (
            <img src={src} alt={alt} style={markdownStyles.img} />
          ),
          hr: () => <hr style={markdownStyles.hr} />,
          p: ({ children }) => <p style={{ margin: "4px 0" }}>{children}</p>,
          ul: ({ children }) => <ul style={{ paddingLeft: 20, margin: "4px 0" }}>{children}</ul>,
          ol: ({ children }) => <ol style={{ paddingLeft: 20, margin: "4px 0" }}>{children}</ol>,
          li: ({ children }) => <li style={{ margin: "2px 0" }}>{children}</li>,
          h1: ({ children }) => <h1 style={{ fontSize: 18, fontWeight: 700, margin: "12px 0 4px" }}>{children}</h1>,
          h2: ({ children }) => <h2 style={{ fontSize: 16, fontWeight: 700, margin: "10px 0 4px" }}>{children}</h2>,
          h3: ({ children }) => <h3 style={{ fontSize: 15, fontWeight: 700, margin: "8px 0 4px" }}>{children}</h3>,
          h4: ({ children }) => <h4 style={{ fontSize: 14, fontWeight: 700, margin: "6px 0 4px" }}>{children}</h4>,
          strong: ({ children }) => <strong style={{ fontWeight: 700 }}>{children}</strong>,
          em: ({ children }) => <em>{children}</em>,
          del: ({ children }) => <del>{children}</del>,
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}

export default ReactMarkdown;
