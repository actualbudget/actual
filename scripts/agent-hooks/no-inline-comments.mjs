#!/usr/bin/env node
/**
 * Agent hook (PostToolUse / afterFileEdit), shared across Claude, Codex, Cursor.
 *
 * Tells the agent to remove inline comments its edit added (AGENTS.md
 * "Comments"). JSDoc, tool directives and bare links are allowed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const ALLOWED = [
  /^\/\*\*/,
  /^\/\/\/\s*</,
  /^\/[/*]\s*(@ts-|@vite|@vitest|@jest|[@#]__|(oxlint|eslint|oxfmt|prettier)-|(istanbul|v8|c8) ignore|webpack[A-Z])/,
  /^\/\*\s*(eslint|globals?|exported)\s/,
  /^\/[/*]\s*(see:?\s+)?https?:\/\/\S+\s*(\*\/)?$/i,
];

function normalize(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function listInlineComments(ts, fileName, text) {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest);
  const comments = new Set();

  function visit(node) {
    if (
      node.kind === ts.SyntaxKind.JsxText ||
      (node.kind >= ts.SyntaxKind.FirstJSDocNode &&
        node.kind <= ts.SyntaxKind.LastJSDocNode)
    ) {
      return;
    }
    const children = node.getChildren(source);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    for (const { pos, end } of [
      ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
    ]) {
      const comment = text.slice(pos, end);
      if (!ALLOWED.some(pattern => pattern.test(comment))) {
        comments.add(normalize(comment));
      }
    }
  }

  visit(source);
  return comments;
}

function readCommittedFile(file) {
  try {
    return execFileSync('git', ['show', `HEAD:./${basename(file)}`], {
      cwd: dirname(file),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

const { tool_input: input = {}, tool_response: response } = JSON.parse(
  readFileSync(0, 'utf8'),
);
const file = input.file_path;
if (!file || !/\.[cm]?[jt]sx?$/.test(file) || !existsSync(file)) {
  process.exit(0);
}

const ts = await import('typescript').then(
  module => module.default,
  () => null,
);
if (!ts) {
  process.exit(0);
}

const edits = [input, ...(input.edits ?? [])];
const written = edits.map(edit =>
  normalize(edit.content ?? edit.new_string ?? ''),
);
const replaced = edits.map(edit => normalize(edit.old_string ?? ''));
const existing = new Set(
  [readCommittedFile(file), response?.originalFile ?? ''].flatMap(text => [
    ...listInlineComments(ts, file, text),
  ]),
);

const added = [
  ...listInlineComments(ts, file, readFileSync(file, 'utf8')),
].filter(
  comment =>
    !existing.has(comment) &&
    written.some(text => text.includes(comment)) &&
    !replaced.some(text => text.includes(comment)),
);

if (added.length > 0) {
  console.error(`This edit to ${file} added inline comments:
${added.map(comment => `  ${comment}`).join('\n')}
Remove them. If the code needs explaining, simplify it, rename things or extract a well-named function, and put the reasoning in the PR description. Don't turn them into JSDoc instead. (AGENTS.md "Comments")`);
  process.exit(2);
}
