import { quoteAlias } from './compiler';
import type { SchemaConfig, ViewFieldsMaker } from './compiler';

function selectFields(fields: Record<string, string>) {
  return Object.keys(fields)
    .map(as => {
      let field = fields[as];
      const needsAs = field !== as;
      // If it's just an identifier, we automatically prefix it with
      // `_.` which makes sure it references the root table
      if (!field.match(/[ .]/)) {
        field = `_.${field}`;
      }
      return needsAs ? `${field} AS ${quoteAlias(as)}` : `${field}`;
    })
    .join(', ');
}

export function makeViews(
  schema: Record<string, Record<string, unknown>>,
  schemaConfig: SchemaConfig,
) {
  const views = schemaConfig.views ?? {};
  const viewStrs: string[] = [];

  Object.keys(views).forEach(table => {
    const { fields: fieldMappings = {}, ...tableViews } = views[table];

    const publicFields = Object.fromEntries(
      Object.keys(schema[table]).map(name => [name, name]),
    );
    const internalFields = { ...publicFields, ...fieldMappings };

    Object.entries(tableViews).forEach(([viewName, view]) => {
      const publicMaker: ViewFieldsMaker = overrides => {
        const fields = { ...publicFields, ...overrides };
        return selectFields(fields);
      };
      const internalMaker: ViewFieldsMaker = overrides => {
        const fields = { ...internalFields, ...overrides };
        return selectFields(fields);
      };

      const viewSql =
        typeof view === 'function' ? view(internalMaker, publicMaker) : view;
      const sql = viewSql.trim().replace(/;$/, '');

      viewStrs.push(`
        DROP VIEW IF EXISTS ${viewName};
        CREATE VIEW ${viewName} AS ${sql};
      `);
    });
  });

  return viewStrs.join('\n');
}
