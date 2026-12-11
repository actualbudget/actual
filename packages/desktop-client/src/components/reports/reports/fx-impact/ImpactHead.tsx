import { useTranslation } from 'react-i18next';

import { headerStyle } from './styles';

export function ImpactHead() {
  const { t } = useTranslation();
  return (
    <thead>
      <tr>
        {[
          t('Month'),
          t('Realized (fee FX beneath)'),
          t('Unrealized change'),
          t('Transfer carry'),
          t('Internal settlement'),
          t('Total change'),
          t('Fee expense'),
          t('Closing unrealized'),
          t('Closing rate'),
        ].map(label => (
          <th key={label} scope="col" style={headerStyle}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}
