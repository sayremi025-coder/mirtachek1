/* =========================================================================
   Мир Тачек — конфигурация
   1. Firebase Console → Project settings → Your apps → Web app → Config.
      Вставьте значения в FIREBASE_CONFIG.
   2. Первый администратор назначается в Firebase Console:
      войдите на сайт (станете покупателем) → Firestore Database → users →
      ваш документ → поле role = "admin". Дальше роли раздает он сам на сайте.
      (Необязательно: можно вписать email в ADMIN_EMAILS и в firestore.rules —
      тогда этот аккаунт станет админом при первом входе автоматически.)
   Пока FIREBASE_CONFIG пустой, сайт работает в демо-режиме (данные в браузере).
   ========================================================================= */

export const USE_DEMO = false; // LIVE по умолчанию

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBJTbCyZHbrijeglKQ9566136AtMlgKrtQ",
  authDomain: "oybek-e501a.firebaseapp.com",
  projectId: "oybek-e501a",
  storageBucket: "oybek-e501a.firebasestorage.app",
  messagingSenderId: "1042259919778",
  appId: "1:1042259919778:web:93a4721870aff250d928fb"
};

// Необязательно. Email владельца (нижний регистр); если заполнен — должен совпадать со списком в firestore.rules
export const ADMIN_EMAILS = [
  // 'owner@gmail.com',
];

export const APP = {
  BRAND: 'Мир Тачек',
  CURRENCY: '₸',
  PHONE_DEFAULT: '+7 707 777 9618',  // телефон в шапке (меняется в «Управление → Настройки»)
  WHATSAPP_DEFAULT: '77077779618',   // WhatsApp для заказов (меняется там же)
  PAGE_SIZE: 12,        // карточки
  TABLE_SIZE: 15,       // строки таблиц
  VIEWS_LIMIT: 2000,    // сколько последних просмотров загружать админу
  LOW_STOCK: 5,         // порог «мало на складе» по умолчанию
  // Категории каталога в порядке плиток на главной (порядок можно поменять в «Управление → Категории»)
  CATEGORIES: ['1 балон арба', '2 балон арба', 'Ошақтар', 'Мангалдар', 'Спец. арба', 'Котелдар', 'Для бетона', 'Балоны', 'Полки, вешалки', 'Разное'],
  FIREBASE_SDK: '10.14.1',
};

export const isFirebaseConfigured = () =>
  Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
