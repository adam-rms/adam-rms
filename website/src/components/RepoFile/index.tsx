import React from "react";
import CodeBlock from "@theme/CodeBlock";

type RepoFileProps = {
  /** Path of the file in the repository, such as deploy/qnap/docker-compose.yml */
  path: string;
  /** Language for syntax highlighting */
  language?: string;
  /** Name shown above the code, when it should differ from the file's own name */
  title?: string;
  /** The file's contents, imported with ?raw so the page always shows the file as it is in the repository */
  content: string;
};

/**
 * Shows a file from the repository (an installer under deploy/, for example) as a code block, so the documentation
 * can never drift from the file people actually use. Follow it with a Markdown link to the file: the Markdown
 * copies of the docs (llms.txt) leave this component out, and the link is what they keep.
 */
export default function RepoFile({
  path,
  language = "yaml",
  title,
  content,
}: RepoFileProps): React.JSX.Element {
  return (
    <CodeBlock language={language} title={title ?? path.split("/").pop()}>
      {content}
    </CodeBlock>
  );
}
