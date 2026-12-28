import path from 'node:path';

function indexTemplate(filePaths: { path: string }[]) {
  const exportEntries = filePaths.map(({ path: filePath }) => {
    const basename = path.basename(filePath, path.extname(filePath));
    const exportName = `Svg${basename}`;
    return `export { ${exportName} } from './${basename}'`;
  });
  return exportEntries.join('\n');
}

export default indexTemplate;
