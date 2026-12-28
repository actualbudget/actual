const DEFAULT_PAGE_ID = 'default-dashboard';

// The default of the column, see the `dashboard_page_sort_order` migration
const UNSET_SORT_ORDER = 1000000000;

// The `multiple_dashboards` migration ran on every device and gave the default
// page a random id each time. The id was never synced, so a change to the page
// on one device made another page on the others. Give it the same id everywhere.
export default async function runMigration(db) {
  db.transaction(() => {
    // The seeded page is always the first row of the table
    const [seeded] = db.runQuery(
      'SELECT id, name, sort_order, tombstone FROM dashboard_pages ORDER BY rowid LIMIT 1',
      [],
      true,
    );

    // Leave a deleted page alone, so that it does not hide the page of a
    // device that still has it
    if (!seeded || seeded.tombstone || seeded.id === DEFAULT_PAGE_ID) {
      return;
    }

    // A device that upgraded earlier may have synced a change to its default
    // page already, which made a row that can lack some of the values
    const [synced] = db.runQuery(
      'SELECT name, sort_order, tombstone FROM dashboard_pages WHERE id = ?',
      [DEFAULT_PAGE_ID],
      true,
    );
    if (synced) {
      db.runQuery('DELETE FROM dashboard_pages WHERE id = ?', [
        DEFAULT_PAGE_ID,
      ]);
    }

    db.runQuery(
      'UPDATE dashboard_pages SET id = ?, name = ?, sort_order = ?, tombstone = ? WHERE id = ?',
      [
        DEFAULT_PAGE_ID,
        synced?.name ?? seeded.name,
        synced && synced.sort_order !== UNSET_SORT_ORDER
          ? synced.sort_order
          : seeded.sort_order,
        synced?.tombstone ?? 0,
        seeded.id,
      ],
    );
    db.runQuery(
      'UPDATE dashboard SET dashboard_page_id = ? WHERE dashboard_page_id = ?',
      [DEFAULT_PAGE_ID, seeded.id],
    );
  });
}
