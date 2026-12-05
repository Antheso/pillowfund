/** Invented bank exports for the wizard's tests; never real statements. */
export const revolutCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-03 10:01:44,Coffee Corner,-3.2,0,EUR,COMPLETED,96.8
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Book Nook,-12.99,0,EUR,PENDING,
CARD_PAYMENT,Current,2026-11-04 18:30:10,2026-11-04 18:30:10,Green Grocer,-20,0,EUR,COMPLETED,76.8
`;

export const revolutTwoPartsCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
TRANSFER,Current,2026-11-02 09:00:00,2026-11-02 09:00:01,To EUR Savings,-50,0,EUR,COMPLETED,46.8
TRANSFER,Savings,2026-11-02 09:00:00,2026-11-02 09:00:01,From EUR Current,50,0,EUR,COMPLETED,150
`;

export const revolutPlnCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-02 08:15:02,Piekarnia,-12,0,PLN,COMPLETED,88
`;

export const revolutUahCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-02 08:15:02,Kavarnia,-120,0,UAH,COMPLETED,880
`;

/** Bank text that needs cleaning up: a legal form in quotes, a chain with its postcode and city. */
export const revolutNamesCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-02 08:15:02,"UAB ""KAVOS NAMAI""",-3.2,0,EUR,COMPLETED,96.8
CARD_PAYMENT,Current,2026-11-03 08:20:00,2026-11-03 08:20:00,"UAB ""KAVOS NAMAI""",-4.5,0,EUR,COMPLETED,92.3
CARD_PAYMENT,Current,2026-11-03 18:00:00,2026-11-03 18:00:00,RIMI HYPER 01234 VILNIUS,-24.8,0,EUR,COMPLETED,67.5
CARD_PAYMENT,Current,2026-11-04 12:00:00,2026-11-04 12:00:00,Green Grocer,-12,0,EUR,COMPLETED,55.5
TOPUP,Current,2026-11-05 09:00:00,2026-11-05 09:00:00,Darbdavys,1250,0,EUR,COMPLETED,1305.5
`;

/** One euro transfer out, for linking with a hryvnia account. */
export const revolutToHryvniaCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
TRANSFER,Current,2026-11-02 10:00:00,2026-11-02 10:00:01,To UAH card,-50,0,EUR,COMPLETED,50
`;

/** A bank no format knows: semicolons, comma decimals, day-first dates. */
export const unknownCsv = `Data;Gavėjas;Suma;Paskirtis
29.11.2026;Duonos namai;-4,80;Kortelės operacija
30.11.2026;Knygynas;-15,20;
01.12.2026;Darbdavys;1250,00;Atlyginimas
`;

export const csvFile = (text: string, name = 'statement.csv') =>
  new File([text], name, { type: 'text/csv' });

export const bytes = (text: string) => new TextEncoder().encode(text);
