import type { i18n as I18n } from 'i18next';

// French translations for the PEA strings. The official French bundle is
// downloaded at build time from the translations repository and has no
// entries for these fork-only keys, so they are overlaid on top of it.
export const peaFrenchTranslations: Record<string, string> = {
  'A payee is mapped to several securities.':
    'Un bénéficiaire est associé à plusieurs valeurs.',
  'A security has an invalid ISIN.': 'Une valeur a un ISIN invalide.',
  'A security has an invalid ticker.': 'Une valeur a un ticker invalide.',
  'A security is missing its payee.': "Il manque le bénéficiaire d'une valeur.",
  'A security is missing its ticker.': "Il manque le ticker d'une valeur.",
  'A ticker is mapped to several payees.':
    'Un ticker est associé à plusieurs bénéficiaires.',
  'Account holding the PEA operations. An off-budget account is recommended.':
    'Compte qui porte les opérations du PEA. Un compte hors budget est recommandé.',
  'Add a security': 'Ajouter une valeur',
  Allocation: 'Allocation',
  'Allocation {{allocation}}': 'Allocation {{allocation}}',
  'Amount does not match quantity × price ± fees':
    'Le montant ne correspond pas à quantité × cours ± frais',
  'Amount sign does not match the operation':
    "Le signe du montant ne correspond pas à l'opération",
  'Base URL of your quotes proxy. Only tickers are sent to it. Leave empty to disable quote fetching.':
    'URL de base de votre proxy de cours. Seuls les tickers lui sont envoyés. Laisser vide pour désactiver la récupération des cours.',
  Cash: 'Liquidités',
  'Current value': 'Valeur actuelle',
  'Day contribution': 'Contribution du jour',
  'Day contribution unavailable': 'Contribution du jour indisponible',
  'Day contribution {{amount}}': 'Contribution du jour {{amount}}',
  'Dividends received': 'Dividendes reçus',
  'Duplicated structured tag': 'Tag structuré en double',
  'Fees must not be negative': 'Les frais ne doivent pas être négatifs',
  'Fix the errors above before saving.':
    "Corrigez les erreurs ci-dessus avant d'enregistrer.",
  'HTTP {{status}}': 'HTTP {{status}}',
  'ISIN (optional)': 'ISIN (optionnel)',
  'Invalid number in a structured tag': 'Nombre invalide dans un tag structuré',
  'Invested + global result = current value':
    'Placé + résultat global = valeur actuelle',
  'Malformed transactions': 'Transactions mal formées',
  'Map each payee to its market ticker (and ISIN when known) so quotes can be fetched.':
    'Associez chaque bénéficiaire à son ticker de marché (et à son ISIN quand il est connu) pour récupérer les cours.',
  'Map payees to tickers in the settings to fetch quotes.':
    'Associez les bénéficiaires à des tickers dans les réglages pour récupérer les cours.',
  'Missing #cours: tag': 'Tag #cours: manquant',
  'Missing #qte: tag': 'Tag #qte: manquant',
  'Missing operation tag': "Tag d'opération manquant",
  'Missing payee': 'Bénéficiaire manquant',
  'No PEA account is configured yet. Choose the PEA account and map its payees to tickers in the settings to see the summary here.':
    "Aucun compte PEA n'est encore configuré. Choisissez le compte PEA et associez ses bénéficiaires à des tickers dans les réglages pour voir la synthèse ici.",
  'No open position.': 'Aucune position ouverte.',
  'No realized result yet.': 'Aucun résultat encaissé pour le moment.',
  'Not configured': 'Non configuré',
  'Open positions': 'Positions ouvertes',
  Overview: 'Vision globale',
  'PEA account': 'Compte PEA',
  'PEA configuration problems': 'Problèmes de configuration du PEA',
  'PEA tracking': 'Suivi du PEA',
  Payee: 'Bénéficiaire',
  'Price must be positive': 'Le cours doit être positif',
  'Quantity must be positive': 'La quantité doit être positive',
  'Quantity {{quantity}} · Average cost {{averageCost}} · {{quote}}':
    'Quantité {{quantity}} · PRU {{averageCost}} · {{quote}}',
  'Quote unavailable': 'Cours indisponible',
  'Quote unavailable (no ticker mapped)':
    'Cours indisponible (aucun ticker associé)',
  'Quote unavailable ({{ticker}}: {{reason}})':
    'Cours indisponible ({{ticker}} : {{reason}})',
  'Quote {{quote}} ({{source}})': 'Cours {{quote}} ({{source}})',
  'Quotes could not be fetched ({{tickers}}). The summary is shown without valuation.':
    "Les cours n'ont pas pu être récupérés ({{tickers}}). La synthèse est affichée sans valorisation.",
  'Quotes could not be fetched for {{tickers}}.':
    "Les cours n'ont pas pu être récupérés pour {{tickers}}.",
  'Quotes proxy URL': 'URL du proxy de cours',
  'Quotes: Yahoo Finance via the quotes proxy, possibly delayed · {{time}}':
    'Cours : Yahoo Finance via le proxy de cours, possiblement différés · {{time}}',
  'Realized gain/loss': 'Perte / gain encaissé',
  'Realized results by security': 'Ventes réalisées par valeur',
  'Recording operations': 'Saisie des opérations',
  'Refresh quotes': 'Actualiser les cours',
  Remove: 'Supprimer',
  'Sale larger than the quantity held':
    'Vente supérieure à la quantité détenue',
  'Sales {{sales}} · Dividends {{dividends}}':
    'Ventes {{sales}} · Dividendes {{dividends}}',
  Save: 'Enregistrer',
  'Save PEA settings': 'Enregistrer les réglages du PEA',
  Securities: 'Valeurs',
  'Select a payee': 'Choisir un bénéficiaire',
  'Set the quotes proxy URL in the settings to fetch quotes.':
    "Renseignez l'URL du proxy de cours dans les réglages pour récupérer les cours.",
  'Several operation tags': "Plusieurs tags d'opération",
  'Start from an empty list': "Repartir d'une liste vide",
  'Structured tag not allowed for this operation':
    'Tag structuré non autorisé pour cette opération',
  'Tag each transaction of the PEA account with its operation: #versement and #retrait for external cash movements, #dividende for dividends, and #achat / #vente with quantity, price and fees, for example "#achat #qte:10 #cours:100.00 #frais:1.99". Buys and withdrawals are negative amounts; sales, dividends and deposits are positive.':
    'Taguez chaque transaction du compte PEA avec son opération : #versement et #retrait pour les mouvements de liquidités externes, #dividende pour les dividendes, et #achat / #vente avec quantité, cours et frais, par exemple "#achat #qte:10 #cours:100.00 #frais:1.99". Les achats et les retraits sont des montants négatifs ; les ventes, les dividendes et les versements sont positifs.',
  'The PEA summary could not be loaded.':
    "La synthèse du PEA n'a pas pu être chargée.",
  'The configured PEA account ({{name}}) is closed.':
    'Le compte PEA configuré ({{name}}) est fermé.',
  'The configured PEA account no longer exists. Choose another account in the settings.':
    "Le compte PEA configuré n'existe plus. Choisissez un autre compte dans les réglages.",
  'The configured account no longer exists. Select another account or clear the configuration.':
    "Le compte configuré n'existe plus. Choisissez un autre compte ou effacez la configuration.",
  'The quotes proxy URL is invalid.': "L'URL du proxy de cours est invalide.",
  'The securities mapping has an unexpected shape.':
    'La correspondance des valeurs a une forme inattendue.',
  'The securities mapping is not valid JSON.':
    "La correspondance des valeurs n'est pas du JSON valide.",
  'The securities mapping version is not supported.':
    "La version de la correspondance des valeurs n'est pas prise en charge.",
  'The stored securities mapping is invalid and could not be loaded:':
    "La correspondance des valeurs enregistrée est invalide et n'a pas pu être chargée :",
  'This account is closed: the PEA card will report it as missing until an open account is selected.':
    "Ce compte est fermé : la carte PEA le signalera comme absent jusqu'à ce qu'un compte ouvert soit choisi.",
  'This account is on-budget: PEA operations will affect your budget. An off-budget account is recommended, but tracking still works.':
    'Ce compte est dans le budget : les opérations du PEA affecteront votre budget. Un compte hors budget est recommandé, mais le suivi fonctionne quand même.',
  Ticker: 'Ticker',
  'Ticker, e.g. AAA.PA': 'Ticker, par ex. AAA.PA',
  'Total invested': 'Montant total placé',
  'Track a French PEA from a dedicated account: the payee represents the security and tags describe each operation.':
    'Suivez un PEA français depuis un compte dédié : le bénéficiaire représente la valeur et les tags décrivent chaque opération.',
  Unavailable: 'Indisponible',
  'Unavailable without quotes': 'Indisponible sans cours',
  'Unknown payee': 'Bénéficiaire inconnu',
  'Unrealized gain/loss': 'Plus-value latente',
  'Unrealized gain/loss unavailable': 'Plus-value latente indisponible',
  'Yahoo error': 'erreur Yahoo',
  'Yahoo error {{code}}': 'erreur Yahoo {{code}}',
  'currency {{currency}} is not EUR': "la devise {{currency}} n'est pas l'euro",
  'invalid response': 'réponse invalide',
  'network error': 'erreur réseau',
  'no price in response': 'aucun cours dans la réponse',
  timeout: 'délai dépassé',
  '{{count}} transaction(s) are excluded from the calculations until their tags are fixed:':
    "{{count}} transaction(s) sont exclues des calculs jusqu'à correction de leurs tags :",
  '{{label}} × {{count}}': '{{label}} × {{count}}',
  '{{name}} (closed)': '{{name}} (fermé)',
  '{{name}} (still held)': '{{name}} (encore détenue)',
};

export function registerPeaFrenchTranslations(i18n: I18n) {
  const applyOverlay = () => {
    i18n.addResourceBundle(
      'fr',
      'translation',
      peaFrenchTranslations,
      true,
      true,
    );
  };
  applyOverlay();
  // The backend loads the official bundle asynchronously when the language
  // changes; re-apply afterwards so it cannot overwrite the overlay.
  i18n.on('loaded', applyOverlay);
  i18n.on('languageChanged', applyOverlay);
}
