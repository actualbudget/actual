import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';

/**
 * Estimate lines as a visually hidden description, for a focusable control
 * to reference with `aria-describedby`.
 */
export function EstimateDescription({
  id,
  lines,
}: {
  id: string;
  lines: string[];
}) {
  if (lines.length === 0) return null;
  return (
    <Text id={id} style={styles.visuallyHidden}>
      {lines.join('. ')}
    </Text>
  );
}
