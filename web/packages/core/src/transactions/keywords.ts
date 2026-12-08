import type { messages } from '../i18n/messages.ts';

type CategoryKey = keyof (typeof messages)['en']['defaults']['categories'];

/**
 * Everyday words that point to a default category, in English and Ukrainian, for guessing a
 * category before there's any history. Each entry is a word start, so `coffee` also matches
 * "coffees" and `піц` matches "піца" and "піцу" (Ukrainian changes word endings a lot).
 *
 * Generic words only: shop and brand names (Rimi, Silpo, Bolt) belong to the merchant
 * dictionary that arrives with CSV import. Keep stems long enough not to catch unrelated
 * words: `кав` would also match "кавун" (watermelon), so the forms of "кава" are listed.
 */
export const categoryKeywords: Readonly<Record<CategoryKey, readonly string[]>> = {
  groceries: ['grocer', 'supermarket', 'bread', 'milk', 'продукт', 'супермаркет', 'хліб', 'молок'],
  eatingOut: [
    'coffee',
    'cafe',
    'café',
    'restaurant',
    'lunch',
    'dinner',
    'breakfast',
    'pizza',
    'burger',
    'sushi',
    'кава',
    'каву',
    'кави',
    'кафе',
    'ресторан',
    'обід',
    'вечеря',
    'вечері',
    'снідан',
    'піц',
    'бургер',
    'суші',
  ],
  homeAndBills: [
    'rent',
    'electric',
    'internet',
    'utilit',
    'оренд',
    'світло',
    'комунал',
    'інтернет',
  ],
  transport: [
    'taxi',
    'bus',
    'train',
    'metro',
    'fuel',
    'petrol',
    'parking',
    'таксі',
    'автобус',
    'потяг',
    'поїзд',
    'метро',
    'пальн',
    'бензин',
    'парков',
  ],
  health: [
    'pharmac',
    'doctor',
    'dentist',
    'medicine',
    'аптек',
    'лікар',
    'стоматолог',
    'ліки',
    'ліків',
  ],
  shopping: ['clothes', 'shoes', 'одяг', 'взутт'],
  fun: ['cinema', 'movie', 'concert', 'game', 'кіно', 'концерт'],
  subscriptions: ['subscription', 'підписк'],
  travel: ['hotel', 'flight', 'готел', 'переліт', 'авіаквит'],
  gifts: ['gift', 'present', 'подар'],
  salary: ['salary', 'wage', 'paycheck', 'зарплат'],
  otherIncome: ['refund', 'cashback', 'повернен', 'кешбек'],
};
