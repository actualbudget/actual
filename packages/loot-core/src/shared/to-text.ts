/**
 * Like `String(value)`, but plain objects become JSON instead of the
 * meaningless "[object Object]".
 */
export function toText(value: unknown): string {
  if (
    typeof value === 'object' &&
    value !== null &&
    value.toString === Object.prototype.toString
  ) {
    try {
      return JSON.stringify(value) ?? '';
    } catch {
      // Circular structures have no JSON form
      return Object.prototype.toString.call(value);
    }
  }
  // oxlint-disable-next-line typescript/no-base-to-string -- plain objects are handled above
  return String(value);
}
