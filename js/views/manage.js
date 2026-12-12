/* Мир Тачек — раздел «Управление» (администратор): пользователи, товары, склад, настройки, журнал */
import { Data } from '../data.js';
import * as D from '../domain.js';
import * as Svc from '../services.js';
import { S, Actions, Views, App, ROLES, ROLE_OPTIONS } from '../state.js';
import { $, esc, num, norm, money, opts, fmtDateTime, fmtDate, ymd, toCSV, download, exportXLSX, hasXLSX, readTable, normalizeImageUrl, probeImage, imageUrlHint, parseImageList } from '../utils.js';
import { icon } from '../icons.js';
import { toast, paginate, pagerHTML, segBtns, emptyState, confirmDialog, formDialog, thumb } from '../ui.js';
import { APP } from '../config.js';

const SUBTABS = [['users', 'Пользователи'], ['products', 'Товары'], ['categories', 'Категории'], ['stock', 'Склад'], ['settings', 'Настройки'], ['audit', 'Журнал']];

/* ------------------------------ Excel-колонки --------------------------- */
export const CATALOG_COLUMNS = [
  ['id', 'ID'], ['sku', 'Артикул'], ['type', 'Тип'], ['name', 'Название'], ['category', 'Категория'], ['description', 'Описание'],
  ['unit', 'Ед. изм.'], ['retailPrice', 'Розница'], ['storePrice', 'Цена магазина'], ['dealerPrice', 'Цена дилера'], ['costPrice', 'Закуп'],
  ['stock', 'Остаток'], ['isNew', 'Новинка'], ['featured', 'На главной'], ['imageUrl', 'Фото (ссылка)'],
  ['images', 'Доп. фото (ссылки)'], ['oldPrice', 'Старая цена'], ['nameKk', 'Название (каз.)'], ['descriptionKk', 'Описание (каз.)'],
];
const ALIASES = (() => {
  const m = {};
  CATALOG_COLUMNS.forEach(([k, ru]) => { m[norm(k)] = k; m[norm(ru)] = k; });
  Object.assign(m, { 'наименование': 'name', 'товар': 'name', 'цена': 'retailPrice', 'розничная цена': 'retailPrice', 'себестоимость': 'costPrice', 'закупочная цена': 'costPrice', 'количество': 'stock', 'кол-во': 'stock', 'фото': 'imageUrl', 'image': 'imageUrl', 'ссылка на фото': 'imageUrl', 'код': 'sku', 'ед.': 'unit', 'единица': 'unit', 'популярное': 'featured', 'доп. фото': 'images', 'дополнительные фото': 'images', 'фото 2': 'images', 'цена до скидки': 'oldPrice', 'акция': 'oldPrice', 'название каз': 'nameKk', 'название (қаз.)': 'nameKk', 'атауы': 'nameKk', 'описание каз': 'descriptionKk', 'сипаттамасы': 'descriptionKk' });
  return m;
})();
const yes = (v) => (typeof v === 'boolean' ? v : /^(да|yes|true|1|\+)$/i.test(String(v ?? '').trim()));
function rowToProduct(row) {
  const p = {};
  Object.keys(row).forEach((k) => { const key = ALIASES[norm(k)]; if (key) p[key] = row[k]; });
  const name = String(p.name ?? '').trim();
  if (!name) return null;
  return {
    id: String(p.id ?? '').trim() || undefined, sku: String(p.sku ?? '').trim(), name,
    type: /услуг|service/i.test(String(p.type || '')) ? 'service' : 'product',
    category: String(p.category ?? '').trim(), description: String(p.description ?? '').trim(), unit: String(p.unit ?? '').trim(),
    retailPrice: num(p.retailPrice), storePrice: num(p.storePrice), dealerPrice: num(p.dealerPrice), costPrice: num(p.costPrice),
    stock: num(p.stock), isNew: yes(p.isNew), featured: yes(p.featured), imageUrl: normalizeImageUrl(p.imageUrl),
    images: String(p.images ?? '').trim() || Array.isArray(p.images) ? parseImageList(p.images) : undefined,
    oldPrice: p.oldPrice === undefined ? undefined : num(p.oldPrice),
    nameKk: p.nameKk === undefined ? undefined : String(p.nameKk).trim(),
    descriptionKk: p.descriptionKk === undefined ? undefined : String(p.descriptionKk).trim(),
  };
}
const productRow = (p) => ({
  'ID': p.id, 'Артикул': p.sku || '', 'Тип': p.type === 'service' ? 'Услуга' : 'Товар', 'Название': p.name, 'Категория': p.category || '', 'Описание': p.description || '',
  'Ед. изм.': p.unit || '', 'Розница': p.retailPrice, 'Цена магазина': p.storePrice, 'Цена дилера': p.dealerPrice, 'Закуп': p.costPrice,
  'Остаток': p.type === 'service' ? 0 : num(p.stock), 'Новинка': p.isNew ? 'да' : 'нет', 'На главной': p.featured ? 'да' : 'нет',
  'Фото (ссылка)': String(p.imageUrl || '').startsWith('data:') ? '' : p.imageUrl || '',
  'Доп. фото (ссылки)': (p.images || []).filter((u) => !String(u).startsWith('data:')).join(' '),
  'Старая цена': num(p.oldPrice) || '',
  'Название (каз.)': p.nameKk || '', 'Описание (каз.)': p.descriptionKk || '',
});
export const SAMPLE_ROWS = [
  ["", "A1-01", "Товар", "Арба 1 балон синяя, жёлтый диск", "1 балон арба", "Сварной кузов из листовой стали, рама из трубы, пневмоколесо 4.00-8 на подшипниках, резиновые ручки. Для сада, огорода и стройки. Нагрузка до 150 кг.", "шт", 24900, 21900, 20500, 0, 10, "нет", "да", "https://drive.google.com/file/d/1zqMfjZtc4ZwT4fiK7hw0Rraq9dY14bOb/view", "https://drive.google.com/file/d/1WytoBx13rVbOEkdczWA-TUBF73Ma4WXD/view https://drive.google.com/file/d/1Kx9-rlNW9e0zAdzDSTDodfzVGvZUrtr3/view https://drive.google.com/file/d/1OvBg4YZOwaitV17r8mZOLGxXV4rKTfxS/view https://drive.google.com/file/d/12UMG_QkQsm1TWyZck0FzX3en_6cNFbnj/view https://drive.google.com/file/d/1wcRy2nTDCD_sdqfiJjdFAXE6kpgu31Hf/view https://drive.google.com/file/d/17SBxOsPJpWCo21RlADl1nXDMT4ieOX-n/view https://drive.google.com/file/d/1fhpnCvHOfYXw1obKz47oZOUWRCBeJtPD/view", "", "Бір балонды көк арба, сары диск", "Болат табақтан пісірілген шанақ, құбыр рама, мойынтіректегі 4.00-8 пневмодөңгелек, резеңке тұтқалар. Бақша мен құрылысқа. 150 кг-ға дейін."],
  ["", "A1-02", "Товар", "Арба 1 балон синяя усиленная", "1 балон арба", "Усиленная рама и опоры, глубокий кузов, колесо 4.00-8 с чёрным диском. Подходит для песка, щебня, бетона. Нагрузка до 200 кг.", "шт", 27900, 24500, 23000, 0, 10, "нет", "да", "https://drive.google.com/file/d/1Gavjm87t3mCMvD967PxGLojPIYb2Oudj/view", "https://drive.google.com/file/d/1ZT6g77lvXGE2exH8_qZRm3zAUk-qKviW/view https://drive.google.com/file/d/1ljTHgSSsdpXV9SzeXglgXqOksl_aotSM/view https://drive.google.com/file/d/15HFhl9NBQp1JlKVObSDLD4o6apAisk1t/view https://drive.google.com/file/d/1jq8kn8dx9PsIVgrgimP8MEODaQn10lLP/view https://drive.google.com/file/d/1ktrmI671LWVnji-ldP02XBYYlzxp5bQI/view https://drive.google.com/file/d/1GmV0PpCi5ZH9mQ8KHR2x24xg3_Kq7SrY/view", "", "Бір балонды күшейтілген көк арба", "Күшейтілген рама мен тіреулер, терең шанақ, қара дискілі 4.00-8 дөңгелек. Құм, қиыршық тас, бетонға. 200 кг-ға дейін."],
  ["", "A1-03", "Товар", "Арба 1 балон чёрная", "1 балон арба", "Сварная тачка в чёрном цвете, рама из трубы, пневмоколесо 4.00-8. Нагрузка до 150 кг.", "шт", 24900, 21900, 20500, 0, 8, "нет", "нет", "https://drive.google.com/file/d/1aP9jWvGYrpGxWLsdWYwvyA1x7QGwfsGX/view", "https://drive.google.com/file/d/1GEuEIc4qGB30LZ0MwPmGkQvye0Ty_xRP/view https://drive.google.com/file/d/10vZbQOHmMhDjJ3fuYZFHHoNCANZ3Mvge/view https://drive.google.com/file/d/1BlQH7Pw5fWseYOieN5qmGMak5GlXWyaE/view https://drive.google.com/file/d/1hK5_aowMsc3TK-pPxT1PQkl5JAiaTQPC/view https://drive.google.com/file/d/1uhuy1Tu5ZaWvpalIqJj8Rj39bfPHdvlO/view https://drive.google.com/file/d/1yYsl9RY9IOnqaKxFp-2DYRyId_0hWplD/view https://drive.google.com/file/d/1aCFozf5aKqcgRw6oFLr3Sk9ida8QFrr2/view", "", "Бір балонды қара арба", "Қара түсті пісірілген арба, құбыр рама, 4.00-8 пневмодөңгелек. 150 кг-ға дейін."],
  ["", "A1-04", "Товар", "Арба 1 балон синяя, колесо 3.00-10", "1 балон арба", "Колесо 3.00-10 с протектором для асфальта и плотного грунта, мягкий ход. Кузов из листовой стали. Нагрузка до 150 кг.", "шт", 26900, 23500, 22000, 0, 8, "да", "нет", "https://drive.google.com/file/d/1_xe4lO0-Gp8arieOaQwzBczY7AXW5yea/view", "https://drive.google.com/file/d/1qx22sWgvBleWv4Y7_VDxOE3KNlTJMBpp/view https://drive.google.com/file/d/1jcX4MKCdHTdiFe3K3Hx9p5tJbs0M_fJR/view https://drive.google.com/file/d/1zFXr8ZthSmf-JxpeTFOuWNc2vVFIOPk4/view https://drive.google.com/file/d/1qtzTlewGUVM8s3QGZta1d-nQ5_tztmOU/view https://drive.google.com/file/d/1ee7vkBQX1aJLz8yCdAWutMS1-Q3CSTQl/view https://drive.google.com/file/d/1cB3FuzJKq-Dr0YAscO6vflPP5qwbnq2Z/view", "", "Бір балонды көк арба, 3.00-10 дөңгелек", "Асфальт пен тығыз топыраққа арналған 3.00-10 дөңгелек, жүрісі жұмсақ. Болат шанақ. 150 кг-ға дейін."],
  ["", "SA-01", "Товар", "Тележка грузовая с откидной площадкой", "Спец. арба", "Двухколёсная грузовая тележка: откидная площадка, колёса из полиуретана (не прокалываются). Для мешков, ящиков, газовых баллонов.", "шт", 32900, 29000, 27000, 0, 6, "да", "да", "https://drive.google.com/file/d/1obwqUV8rtshwsGnOPWmpkOF_3tMGucBH/view", "https://drive.google.com/file/d/1vILRLSQx0-3_Hj4yXjc6XsbggXBQYIUD/view https://drive.google.com/file/d/1QmfL_DW4jSSYZfw6uZ3N3RQnuq40vnrr/view https://drive.google.com/file/d/1VDqMZSRqj-LToKegvFBxatJqGWxfo-u7/view https://drive.google.com/file/d/1CFySBAW57gTq4W4CNo3awDFectlyt3xN/view https://drive.google.com/file/d/1E5EqdRipZD-Gmn7szMZKNwujh7cAEHu3/view https://drive.google.com/file/d/1A9MNVW4npDDxN3Ss3bTNuxjk8vxakg8j/view https://drive.google.com/file/d/1vGMKAuj-uIXfRRx0NVnXLgzd8YSjP2sT/view", "", "Ашылатын алаңы бар жүк арбасы", "Екі дөңгелекті жүк арбасы: ашылатын алаң, тесілмейтін полиуретан дөңгелектер. Қап, жәшік, газ баллонына."],
  ["", "A1-05", "Товар", "Арба 1 балон серая, колесо GUNES", "1 балон арба", "Кузов из толстого листа, опоры из арматуры, колесо с оцинкованным диском. Надёжная рабочая тачка. Нагрузка до 180 кг.", "шт", 25900, 22900, 21500, 0, 6, "нет", "нет", "https://drive.google.com/file/d/1PPnPJKC3D1MitZJKuKp-SCXNIVzpIpEo/view", "https://drive.google.com/file/d/1J-UDcViYCndlz-uib7yd5tWAzOTyJPw_/view https://drive.google.com/file/d/1uF0XidAaSvtdziv6Zw2XbVUh4RStyOQ9/view https://drive.google.com/file/d/1dB9TzaPB-VwOsJGJxkDms8t2qyWE8Wlf/view https://drive.google.com/file/d/1i6qGCwRJgg79qua1RYLQFsGSFtUzKEzA/view https://drive.google.com/file/d/1Iu1QWR-n2mfkgr1gPsM8lhO1-TVTQ49W/view https://drive.google.com/file/d/1YvIVGBHSQyrA2SfYXtPK93lj-KQ8vCX5/view https://drive.google.com/file/d/1vxaW_EW973H5g_i-4nAKpyraFMwAacSD/view", "", "Бір балонды сұр арба", "Қалың табақтан шанақ, арматура тіреулер, мырышталған дискілі дөңгелек. 180 кг-ға дейін."],
  ["", "SA-02", "Товар", "Тележка грузовая с колёсами 2 шт.", "Спец. арба", "Прочная двухколёсная тележка с широкой площадкой и упором. Для склада, магазина и хозяйства.", "шт", 28900, 25500, 24000, 0, 6, "нет", "нет", "https://drive.google.com/file/d/1xzEUJa3IzqH6d8z1GtdG-T5ZJ5dKA4se/view", "https://drive.google.com/file/d/1BvpmI-BRx9gbVv6-_H_4UwspKoDS7WPm/view https://drive.google.com/file/d/1VPywFCcUeYlg_NuPK8de6uex_axz0zZc/view https://drive.google.com/file/d/18Unddg5rcnjOukf2bmHiHblCjPF-ob7i/view https://drive.google.com/file/d/1LqIhMISCZBV9TcyiJzeKMNyl4lhYeIZB/view https://drive.google.com/file/d/1xs_G8nt9qZK288wS34EOcYjG-i4kt4Zy/view https://drive.google.com/file/d/130v_knu6QI-M759Rf-3G71Fo4FlUJhgM/view https://drive.google.com/file/d/1wyMvX6f6Oivzp1vw0uPstj9V9lphS3Q_/view", "", "Екі дөңгелекті жүк арбасы", "Кең алаңы бар берік екі дөңгелекті арба. Қойма, дүкен және шаруашылыққа."],
  ["", "A1-06", "Товар", "Арба 1 балон зелёная", "1 балон арба", "Садовая тачка зелёного цвета, сварной кузов, пневмоколесо 4.00-8, устойчивые опоры. Нагрузка до 150 кг.", "шт", 24900, 21900, 20500, 0, 10, "нет", "да", "https://drive.google.com/file/d/1J2BhN4TT0EablwPh4tK3AKpDjIRYzXw4/view", "https://drive.google.com/file/d/1ozk6XZlro1Tz-wXqufQ8RbsiwVf8BgAz/view https://drive.google.com/file/d/1cgNdvrZlJtLt3qyxe5pRJwmgnpvvEZdt/view https://drive.google.com/file/d/1iWIPc6MuDqQqdXK71Cyvg2wIKO3QU3LP/view https://drive.google.com/file/d/1bpOt_JuZ1ZAHVIIxvN6tgyu6ink9yrXa/view https://drive.google.com/file/d/1PeD3vf2h5U1RZq-PdFuVxaFGp3c1wjuP/view https://drive.google.com/file/d/1b5tHNzaA18Kppd5g_zpbzV2jcLAcMJyj/view", "", "Бір балонды жасыл арба", "Жасыл бақша арбасы, пісірілген шанақ, 4.00-8 пневмодөңгелек, берік тіреулер. 150 кг-ға дейін."],
  ["", "A1-07", "Товар", "Арба 1 балон на автомобильном колесе", "1 балон арба", "Тачка с большим автомобильным колесом R13: легко едет по бездорожью и рыхлой земле, выдерживает большой вес. Нагрузка до 250 кг.", "шт", 34900, 31000, 29000, 0, 4, "нет", "нет", "https://drive.google.com/file/d/1sU9nGGyPbp4yAiCsI5zpQwBol1JMC3dF/view", "https://drive.google.com/file/d/1ATTJuwIC9XCirbu_pVpXx1LuWQn6vG6i/view https://drive.google.com/file/d/1UZPKMmJ269N-BBA9p7oGkz4zH70HAqCG/view https://drive.google.com/file/d/1fnHTO7bVIioPJ5vIIBhjAAN9vTpvE6JX/view https://drive.google.com/file/d/1gFnfhEJKzfF7TBULea3dDSTsa6VbOY--/view https://drive.google.com/file/d/1hEustRdjWI-v0i20b4vivFKQL7SIN2NZ/view https://drive.google.com/file/d/1ob1B1xOjXY4-IGOehKCgb6RJjXWrlBNT/view", "", "Автокөлік дөңгелегіндегі бір балонды арба", "R13 үлкен автодөңгелекті арба: жолсыз жерде оңай жүреді, ауыр жүкке шыдайды. 250 кг-ға дейін."],
  ["", "A2-01", "Товар", "Арба 2 балон синяя", "2 балон арба", "Двухколёсная тачка: не опрокидывается, удобно возить тяжёлые грузы. Пневмоколёса 4.00-8, ручка-скоба. Нагрузка до 250 кг.", "шт", 39900, 35500, 33000, 0, 5, "нет", "да", "https://drive.google.com/file/d/1nQwL7qd90uTvIHj33sjGGPZag3-3a_Ns/view", "https://drive.google.com/file/d/1eUm-c7orU1JtsZFigwr2dIKf47jfbHJX/view https://drive.google.com/file/d/1j6QeUUpsL1_fsn0VwrsbSBs8KOcnFN_J/view https://drive.google.com/file/d/1b1pSjUiAj0parjkgORSZ8mV9WdRqc2GH/view https://drive.google.com/file/d/1iZETHRnZ5eTm5m7XsLKW07C3AKMKFdfh/view https://drive.google.com/file/d/1Z7Q2gbTEd9vnBvJeW0_Q1AHGkQl7P-Gg/view https://drive.google.com/file/d/14nWnyf4ie7Ne-BYEE3DFPMTyhM3hUSxq/view", "", "Екі балонды көк арба", "Екі дөңгелекті арба: аударылмайды, ауыр жүк тасуға ыңғайлы. 4.00-8 пневмодөңгелектер. 250 кг-ға дейін."],
  ["", "A2-02", "Товар", "Арба 2 балон на автомобильных колёсах", "2 балон арба", "Большая двухколёсная тачка на автомобильных колёсах R13–R15. Вместительный кузов, для стройки, фермы и вывоза мусора. Нагрузка до 400 кг.", "шт", 54900, 49000, 46000, 0, 3, "да", "да", "https://drive.google.com/file/d/1T5XWyr9FyL8sY2-e0uHS-IE1xHCfJhP4/view", "https://drive.google.com/file/d/17lJJjIRQ1T346PyGBkyq4aMSf1O0stJE/view https://drive.google.com/file/d/1U2m2FoCgJaxvBkY0Jz6vyoj94z2OF2oF/view https://drive.google.com/file/d/1swWGLdtKiuENcI3PSfgtflNHCsaL59qu/view https://drive.google.com/file/d/14zg5KdUHQHtNkx5b3KERmUvoKqJDLI63/view https://drive.google.com/file/d/1II05bSKaCPXOaxL5ucyHdaAbVP3Ngwtq/view https://drive.google.com/file/d/1OfF36Hzd3azMmd1Q508Ysk8o3mn7pHRK/view https://drive.google.com/file/d/1pDr63utRahXszM8h7TzgWrV9GIWF_NJ2/view", "", "Автокөлік дөңгелектеріндегі екі балонды арба", "R13–R15 автодөңгелектеріндегі үлкен арба. Сыйымды шанақ: құрылыс, ферма, қоқыс шығаруға. 400 кг-ға дейін."],
  ["", "A2-03", "Товар", "Арба 2 балон с высокой ручкой", "2 балон арба", "Двухколёсная тачка на автомобильных колёсах с высокой П-образной ручкой — удобно толкать перед собой. Нагрузка до 400 кг.", "шт", 56900, 51000, 48000, 0, 3, "нет", "нет", "https://drive.google.com/file/d/1rNjeSsCVhGzxeu_aoeZiZAyx9MZML8g9/view", "https://drive.google.com/file/d/1SD25reW-eoUBanbtmVamZ-3v5pQVRNUi/view https://drive.google.com/file/d/1GMdsSBJ_47RVm3fDdqRtZL7tuESoM8wB/view https://drive.google.com/file/d/1xnw3DGxDG9aVVXuBPgGNHAoJDTsvf2-B/view https://drive.google.com/file/d/1LoDVXqzvKBk59Khzbolo7zJgF3XWgyq_/view https://drive.google.com/file/d/1UEFqxQkczo2c18p3HHycyvD2f-uYpR2G/view https://drive.google.com/file/d/19QSGSN0IGPYB5J3ZPzkWZmsbm0AUtNBh/view https://drive.google.com/file/d/1_qY-IgjDNyL8H9z5br4cyIw_p66QnfNM/view", "", "Биік тұтқалы екі балонды арба", "Биік П-тәрізді тұтқасы бар автодөңгелекті арба — алдыңнан итеру ыңғайлы. 400 кг-ға дейін."],
  ["", "OS-01", "Товар", "Ошақ малый с трубой", "Ошақтар", "Печь-ошақ под казан, сталь 2 мм, труба для дыма, ручки для переноски, устойчивые ножки. Под казан 10–15 л.", "шт", 17900, 15500, 14500, 0, 8, "нет", "да", "https://drive.google.com/file/d/1wKJqzPVFDh2tXprH5KdHv64VGjsv78d8/view", "https://drive.google.com/file/d/1EOeJKHNLl5NbXRNPGx31_xfkGC55BdK5/view https://drive.google.com/file/d/1zukVWEOBN646kHhRs0H7FMAFN5p2jqKx/view https://drive.google.com/file/d/1NRj6WKqAa-uKwO3lFhwqb_8JiIIYsQgt/view https://drive.google.com/file/d/1BuLCeU_khmR3IIErW6NrGlcjlUm3jvTY/view https://drive.google.com/file/d/1lddIFV4Uotc4L7M58zGou0fTY7g_3T_e/view https://drive.google.com/file/d/19oFQ8c9kYn_jJtgmxXsPWybw7R58LWdM/view https://drive.google.com/file/d/1OLIwu8op8MqRIKlVWEyHvZLg3rIOgVLD/view", "", "Мұржасы бар кіші ошақ", "Қазанға арналған ошақ, 2 мм болат, түтін мұржасы, тасымалдау тұтқалары, берік аяқтар. 10–15 л қазанға."],
  ["", "OS-02", "Товар", "Ошақ большой с дверцей", "Ошақтар", "Большой ошақ с проёмом для дров, перфорированное дно для тяги, труба, ручки. Под казан 20–40 л.", "шт", 24900, 21900, 20500, 0, 6, "нет", "да", "https://drive.google.com/file/d/1EQwR-8fNP4OaRFxuU_V3J9hgAuCKqv6Z/view", "https://drive.google.com/file/d/1vBivp1W1fENpA_VRc6nQIsOSVUTMGUyY/view https://drive.google.com/file/d/1SD_HIr0kZYGpuirjlMAqewLmIXZrIVT8/view https://drive.google.com/file/d/1u0ZuVd75ibHhcOfN5cZL678ahL5zJrsi/view https://drive.google.com/file/d/1Ih7ySsB1-gKSfo8v0GxuNFqwiqxyE6G_/view https://drive.google.com/file/d/1Vtz2BGnIQR8PAcm5niKZEXrk6hdibd19/view https://drive.google.com/file/d/1t9CWE7lM9RxyD9WNrgsiCStb60VG9bZ1/view https://drive.google.com/file/d/1NOBn3-2U8jOtdVKWUKsnde5LuBtdJA56/view", "", "Есігі бар үлкен ошақ", "Отын салатын ойығы бар үлкен ошақ, тартуға арналған тесікті түп, мұржа, тұтқалар. 20–40 л қазанға."],
  ["", "RZ-01", "Товар", "Урна уличная поворотная", "Разное", "Металлическая урна на опоре, ведро поворачивается для удобной очистки. Порошковая окраска.", "шт", 18900, 16500, 15500, 0, 5, "нет", "нет", "https://drive.google.com/file/d/1E7J5OcvMLMLIMGgeO_ev8Gb-I8KjbBfj/view", "https://drive.google.com/file/d/1MCt5x3wblp8Bu3we-BNuzKShMVtBG6QY/view https://drive.google.com/file/d/1e9NIWXc5hp2EDaZgBnnjNr4oHd4yBY4I/view https://drive.google.com/file/d/1gc7GeB9RLFbxOcxxfFm4ctpHOqsLfaGs/view https://drive.google.com/file/d/1COYCkgZwg1gpM8b5qLGMJ9f_QHxf9awJ/view https://drive.google.com/file/d/1Sx2UkvnKzwlTjzrIawNnuH7PhON-4bWi/view https://drive.google.com/file/d/1elbGpEd19uGhIr8GX7xqQYVWhAR4caSM/view", "", "Бұрылмалы көше урнасы", "Тіреудегі металл урна, тазалау үшін шелегі бұрылады. Ұнтақты бояу."],
  ["", "PV-01", "Товар", "Вешалка напольная", "Полки, вешалки", "Напольная вешалка из витой трубы: 10 крючков сверху, крючки для сумок, устойчивая тренога, заглушки на ножках.", "шт", 12900, 11000, 10200, 0, 10, "нет", "да", "https://drive.google.com/file/d/1D0ukalLKI1jeocT8hkeFmOQo5WghxUiZ/view", "https://drive.google.com/file/d/1-zoNXkvrqTAG5IKbJKtZzf6G3jbf9tfb/view https://drive.google.com/file/d/1Kj5ralgktzniJcJ7lwez0VndI7aepc8f/view https://drive.google.com/file/d/1JHvLnVXXuUZULD560K1poOagpVQp9DXK/view https://drive.google.com/file/d/1T7Qx3hMWR9orps3xpMtiv19Wq-P_LWvB/view", "", "Еденге қоятын киім ілгіш", "Ширатылған құбырдан жасалған ілгіш: жоғарыда 10 ілмек, сөмкеге ілмектер, берік үш аяқ."],
  ["", "BL-01", "Товар", "Колесо для тачки 4.00-8 в сборе", "Балоны", "Пневмоколесо 4.00-8 с диском и подшипниками, ось 20 мм. Подходит для большинства садовых тачек.", "шт", 6900, 5900, 5500, 0, 30, "нет", "нет", "https://drive.google.com/file/d/1JjAdRaPGS-4tYBOjiQbOVvO8xXG6h87S/view", "https://drive.google.com/file/d/1nPf8fgz4gQ9s3cKbuEwxkVbzRLfs1WvU/view https://drive.google.com/file/d/1e1iNKminXbvhAp1CAXeQT7EgkkdOHv-l/view https://drive.google.com/file/d/1QBQvJDs5TqgGbLXBc8smfuox3IL5uin5/view https://drive.google.com/file/d/1_G0i1-MS7HJdYISemAQB6dpMCdn4QCaV/view https://drive.google.com/file/d/18CH_a-upyTyuIp1WNlgGwR3Lr9A1U7Ir/view https://drive.google.com/file/d/1t-9nifn6P7r7SU2VjC7vryu-Rvy502ks/view https://drive.google.com/file/d/1OXpnz5EoU8dILp8gxRjkxyAc8fskk083/view", "", "Арбаға арналған 4.00-8 дөңгелек жинағы", "Дискі мен мойынтіректері бар 4.00-8 пневмодөңгелек, ось 20 мм. Көптеген бақша арбаларына сәйкес."],
  ["", "MG-01", "Товар", "Мангал с узором «огонь»", "Мангалдар", "Мангал из стали 3 мм с вырезанным узором, ручки для переноски. На 8–10 шампуров.", "шт", 16900, 14800, 13900, 0, 8, "нет", "да", "https://drive.google.com/file/d/1ircVPk75zNYznHMdKOtBpLS-oBJ42tUR/view", "https://drive.google.com/file/d/1kJRr32zGfJtblKPi2VDFUuJz3Khbx9ky/view https://drive.google.com/file/d/1jQkCtkfWNp26JGbILprZcGzPRCtO0eiv/view https://drive.google.com/file/d/1SWz2BCx3U7izsWhelEXm73v4gH-MwUFu/view https://drive.google.com/file/d/1EeiGgrp04OCDun7yxuUXZcThu-uBytM7/view https://drive.google.com/file/d/1MEZyWoPUZwWcUlwqZXG3VKt8ceevGw-o/view https://drive.google.com/file/d/1EyPFj-c4lGix1L-SaNS0H1WqkxZvCYgA/view", "", "«От» өрнегі бар мангал", "Ою өрнегі бар 3 мм болат мангал, тасымалдау тұтқалары. 8–10 шампурға."],
  ["", "MG-02", "Товар", "Мангал на ножках с поддувом", "Мангалдар", "Длинный мангал с отверстиями для поддува и ручкой, сварной корпус. На 12–14 шампуров.", "шт", 14900, 13000, 12200, 0, 8, "нет", "нет", "https://drive.google.com/file/d/1teVExBh5mNcBhNikjfhmz2bUaz-fTKdA/view", "https://drive.google.com/file/d/1oc6w6b6z_v4TFc-HfEapDoFncN7P-8Be/view https://drive.google.com/file/d/1iFqUpAXCmDp69nKRXFTRLEomcVxqG_zv/view https://drive.google.com/file/d/1gRgOZBBpqGzPN3GXLK-gSfs3ZioABdzO/view https://drive.google.com/file/d/1bFeqCyCpO5U5gje7f0wq_p__EqJLtA7m/view https://drive.google.com/file/d/1SYnw_7aQ3A11CTUSphHynRbmFfoo0nBh/view https://drive.google.com/file/d/1bUuZaB11YP52-ujscq1y2R-eDxJAxaM0/view", "", "Желдеткіш тесіктері бар аяқты мангал", "Желдеткіш тесіктері мен тұтқасы бар ұзын мангал, пісірілген корпус. 12–14 шампурға."],
  ["", "MG-03", "Товар", "Мангал складной на высоких ножках", "Мангалдар", "Мангал на съёмных высоких ножках — готовить удобно стоя. Ножки снимаются для перевозки.", "шт", 15900, 13900, 13000, 0, 8, "нет", "нет", "https://drive.google.com/file/d/1nsxAPCuCT9Ac4V8Q4oGrPKQLjclxkppf/view", "https://drive.google.com/file/d/1H5kD-jUZSGg7VxQYrUlRXQPdJ6qDPHoQ/view https://drive.google.com/file/d/1Q54zaBgiqhy38SyHX4x0DwgjCRBpaLJC/view https://drive.google.com/file/d/1LoPOSq1tDkFCO79FlVc8cwyBfoFJDNwF/view https://drive.google.com/file/d/1jpmUzq_FZlo9Zqo9cTCSTzTwSWV3JR-m/view https://drive.google.com/file/d/133nYPppvsfkwGASVbVBh-t0saHDG60ga/view https://drive.google.com/file/d/1Xw3qpm1riCEsbODvV7gCd544XL3DeKkV/view", "", "Биік аяқты жиналмалы мангал", "Шешілетін биік аяқтардағы мангал — тұрып пісіруге ыңғайлы. Тасымалдау үшін аяқтары шешіледі."],
  ["", "MG-04", "Товар", "Мангал разборный с полочкой", "Мангалдар", "Разборный мангал (лазерная резка): собирается без инструментов, боковая полочка под казан или чайник.", "шт", 19900, 17500, 16500, 0, 6, "да", "да", "https://drive.google.com/file/d/1_ywjxOdVL5n8QzFmFJW4Ulb0y9FFQqFT/view", "https://drive.google.com/file/d/1eqFO52F4lynM5vshuSoQvum0RSxS9m0E/view https://drive.google.com/file/d/1fGGEI4Aq6RgW4X82sn9batWV0hGMbEex/view https://drive.google.com/file/d/1IMiqVd5rcUM7x985ZuG8oBABV4Z95qYW/view https://drive.google.com/file/d/10jmjsmimYASf-2bpGNV4HqgowODx6oMi/view https://drive.google.com/file/d/158NFVFb1jgO1WcgOco4Cs5ntMXAcgnAa/view https://drive.google.com/file/d/1Hfjg2ehqc7KpB0jynrAeJ5o8NhauIR9L/view", "", "Сөресі бар құрастырмалы мангал", "Құрастырмалы мангал (лазермен кесу): құралсыз жиналады, қазан не шәйнекке бүйір сөре."],
  ["", "MG-05", "Товар", "Мангал с площадкой под казан", "Мангалдар", "Мангал с расширенной частью под казан: жарить шашлык и готовить в казане одновременно.", "шт", 21900, 19200, 18000, 0, 5, "нет", "нет", "https://drive.google.com/file/d/1kyxJJpc2jKk42tUfLQZMEGsdX46rmTco/view", "https://drive.google.com/file/d/1rucPYzvxHG5D_DotW15UwckrnUeAlMAu/view https://drive.google.com/file/d/11aMfOt_rYuLGPXrFdjSSbFMHO0WP-lEN/view https://drive.google.com/file/d/1Bgt_kh_EaqtsVMwY_n8Wu60xiQTbgNEo/view https://drive.google.com/file/d/16iy8DOi39xhxuiUeef5B43Yt3nBVnJ0s/view https://drive.google.com/file/d/1t7nKRIZkvl28t4w3p2FrIQKdQVQsGwqp/view https://drive.google.com/file/d/1446BYC7uMGgT0cDV_gpQMtD38nNDNhP0/view", "", "Қазан алаңы бар мангал", "Қазанға арналған кең бөлігі бар мангал: кәуап пен қазанды бір уақытта пісіруге."],
  ["", "BT-01", "Товар", "Закладная пластина с анкерами", "Для бетона", "Стальная закладная пластина с приваренной арматурой для заливки в бетон. Размер под заказ.", "шт", 1500, 1300, 1200, 0, 100, "нет", "нет", "https://drive.google.com/file/d/1Ing4qs1lsMuS0P0M4p9zPjtD765goj7B/view", "https://drive.google.com/file/d/12Y-YU8XCRZ_1JkiNnG0LR_jH2HDJdzCH/view https://drive.google.com/file/d/1AU6rscHCbJbHtdgcrCCkEWRHKVuMOXSc/view https://drive.google.com/file/d/1hfxKRrqxP-PCRTHQZ0a-Lc3yc7RCQz_A/view https://drive.google.com/file/d/1J1fa7qDghsftK9VWzfv7wmLyz3RqGeCx/view https://drive.google.com/file/d/1azYThMbilN7E-hVeP_HZZCGExDYiZvZz/view https://drive.google.com/file/d/1er6Ck3kZOh_50SkeaQ79dQg1mwp27mR_/view", "", "Анкерлі ендірме пластина", "Бетонға құюға арналған арматурасы пісірілген болат пластина. Өлшемі тапсырыс бойынша."],
  ["", "BT-02", "Товар", "Хомут арматурный", "Для бетона", "Хомут из арматуры для каркасов фундамента и колонн. Размеры под заказ.", "шт", 300, 250, 230, 0, 500, "нет", "нет", "https://drive.google.com/file/d/1AgIGLP472DM0shg8yYrxw2pyVhPi6n8o/view", "https://drive.google.com/file/d/19pzEf7Exj_bGxVF7HhXXZAto_YaVAKLg/view https://drive.google.com/file/d/1vlp2--IwpdT7-W-1LNbtMvuFj8uvWVne/view https://drive.google.com/file/d/1-TANgoOU_F4GWnmPuSmmCKbmYPSGTtBd/view https://drive.google.com/file/d/1aeEEV5v5hbyHLhJDCL4t_E72AKNzKHC5/view https://drive.google.com/file/d/1LysCHh3g1Li2d5xcr55lCoPeMmOS3aIx/view https://drive.google.com/file/d/1lqWFvVpo9q77VERLKXy_LiP65B0pSpzv/view", "", "Арматура қамыты", "Іргетас пен бағана қаңқасына арналған арматура қамыты. Өлшемі тапсырыс бойынша."],
  ["", "MG-06", "Товар", "Мангал разборный, лазерная резка", "Мангалдар", "Разборный мангал с фигурными стенками, собирается за минуту, в разобранном виде занимает мало места. Рисунок на стенках — под заказ.", "шт", 22900, 20000, 18800, 0, 6, "да", "да", "https://drive.google.com/file/d/1mfquYp1crlPYO60YGWznvOj8x15ra_1_/view", "https://drive.google.com/file/d/1eyn5-RlUi8d12LQn5eIx_lRv8CNYPJYD/view https://drive.google.com/file/d/1GksxdxlkBkJ1Xofdx6kKCndG7Hues8h8/view https://drive.google.com/file/d/1x8xoVL_bHpmK45zoGBWO6zJmwrlFBYKX/view https://drive.google.com/file/d/19UGpz42Z7mJ8364LC5kc7Zcznq8srRV9/view https://drive.google.com/file/d/1y91jpYmiFhQyP_Yihe_ZG628OS-zsMyr/view https://drive.google.com/file/d/1QfnYmNN8Umpdogmkpo1Qda_XenYfGHZ_/view", "", "Құрастырмалы мангал, лазермен кесу", "Өрнекті қабырғалы құрастырмалы мангал, бір минутта жиналады, жиналмаған күйде аз орын алады. Өрнегі тапсырыс бойынша."],
  ["", "MG-07", "Товар", "Мангал складной на петлях", "Мангалдар", "Мангал со складными ножками на болтах: раскладывается за секунды, удобно брать на природу.", "шт", 13900, 12200, 11400, 0, 8, "нет", "нет", "https://drive.google.com/file/d/1Nc1KRs02ODr_7ndOjmaZjqB7BsI1oyqY/view", "https://drive.google.com/file/d/1jUcvawI-J6BLlzdBJGUrPslJbBZ7m_i3/view https://drive.google.com/file/d/1IiD8_3gx_nEitdvm_IlW3w00Gysi82PQ/view https://drive.google.com/file/d/1NVLhLna7KFmW_jnAQbsDZMfB1UGUqaDo/view https://drive.google.com/file/d/1HS1ObUiNCt44xNr0aATTwOixleamHYSA/view", "", "Топсалы жиналмалы мангал", "Болтпен бекітілген жиналмалы аяқты мангал: бірнеше секундта ашылады, табиғатқа алып шығуға ыңғайлы."],
  ["", "KT-01", "Товар", "Печь-котёл с баком для воды", "Котелдар", "Отопительная печь с баком из нержавейки для горячей воды, топка с колосниками и зольником. Для бани, дачи, мастерской.", "шт", 119000, 108000, 102000, 0, 2, "да", "да", "https://drive.google.com/file/d/1Ehwheeg720rqgluN25RWB_ZcBaLkNuyf/view", "https://drive.google.com/file/d/1nsF_U9lD3mByVQpDgGpbRwZr10LvRJUr/view https://drive.google.com/file/d/1EUoI4iENeVYlrHEJtzx9oMQeeh4utgLs/view https://drive.google.com/file/d/17lwk6dewfMt_yRK9UCdwgR9UQ7oM1Nv-/view https://drive.google.com/file/d/1f2fpgxt5GxMD-Sf01Fn-udDCtfGwmawl/view https://drive.google.com/file/d/1Pt6NnKA7Qu2N2oXXDTpMdftcyGVHmp-y/view https://drive.google.com/file/d/1eurByNqbwIslpfLKp8hvMCrG04Qpo_Z9/view", "", "Су багы бар пеш-қазандық", "Ыстық суға арналған тот баспайтын багы бар жылыту пеші, торлы оттық пен күл жәшігі. Монша, саяжай, шеберханаға."]
];

/* ------------------------------- Подразделы ---------------------------- */
function usersBody() {
  const f = S.manage, q = norm(f.q);
  const list = D.users().filter((u) => f.role === 'all' || u.role === f.role)
    .filter((u) => !q || norm([u.name, u.email, u.phone].join(' ')).includes(q))
    .sort((a, b) => num(b.createdAt) - num(a.createdAt));
  const pg = paginate(list, f.page, APP.TABLE_SIZE); f.page = pg.page;
  const me = D.myUid();
  const counts = Object.fromEntries(ROLE_OPTIONS.map(([r]) => [r, D.users().filter((u) => u.role === r).length]));
  return `<div class="metrics" data-live="um">${ROLE_OPTIONS.map(([r, l]) => `<div class="metric"><span>${esc(l)}</span><b>${counts[r]}</b></div>`).join('')}</div>
    <div class="toolbar">
      <label class="search">${icon('search')}<input type="search" data-bind="manage.q" value="${esc(f.q)}" placeholder="Имя, email, телефон" aria-label="Поиск пользователей"></label>
      <select data-bind="manage.role" aria-label="Роль">${opts([['all', 'Все роли'], ...ROLE_OPTIONS], f.role)}</select>
      ${Data.isDemo() ? `<button type="button" class="btn btn--ghost btn--sm" data-action="user-demo-add">${icon('plus')}Демо-пользователь</button>` : ''}
    </div>
    <p class="note">Каждый, кто входит впервые, становится покупателем. Роль меняет только администратор. Название магазина (имя пользователя) должно быть уникальным.</p>
    <section class="panel panel--flush" data-live="ut"><div class="table-wrap">${list.length ? `<table class="table"><thead><tr><th>Пользователь</th><th>Контакты</th><th>Роль</th><th>Статус</th><th>Регистрация</th><th></th></tr></thead>
      <tbody>${pg.items.map((u) => `<tr>
        <td><b>${esc(u.name || '—')}</b>${u.uid === me ? '<small>это вы</small>' : ''}</td>
        <td>${esc(u.email || '—')}<small>${esc(u.phone || '')}</small></td>
        <td><select data-user-role="${esc(u.uid)}" aria-label="Роль" ${u.uid === me ? 'disabled' : ''}>${opts(ROLE_OPTIONS, u.role)}</select></td>
        <td>${u.blocked ? '<span class="status status--danger">Заблокирован</span>' : '<span class="status status--ok">Активен</span>'}</td>
        <td>${fmtDate(u.createdAt)}<small>вход: ${fmtDate(u.lastLoginAt)}</small></td>
        <td><div class="actions"><button type="button" class="icon-btn icon-btn--sm" data-action="user-edit" data-id="${esc(u.uid)}" title="Изменить имя и телефон" aria-label="Изменить">${icon('edit')}</button>
          ${u.uid !== me ? `<button type="button" class="btn btn--ghost btn--sm" data-action="user-block" data-id="${esc(u.uid)}">${icon(u.blocked ? 'check' : 'ban')}${u.blocked ? 'Разблокировать' : 'Блокировать'}</button>` : ''}</div></td>
      </tr>`).join('')}</tbody></table>` : emptyState('users', 'Пользователей нет', 'Они появятся после первого входа.')}</div>${pagerHTML('manage', pg)}</section>`;
}

function productsBody() {
  const f = S.mprod, q = norm(f.q);
  const list = D.products().filter((p) => f.type === 'all' || (p.type || 'product') === f.type)
    .filter((p) => !q || norm([p.name, p.sku, p.category].join(' ')).includes(q))
    .sort((a, b) => num(b.updatedAt) - num(a.updatedAt));
  const pg = paginate(list, f.page, APP.TABLE_SIZE); f.page = pg.page;
  return `<div class="two-col">
    <form class="panel stack" id="productForm" novalidate>
      <div class="panel__head" style="margin:0"><h2 class="panel__title" id="pfTitle">Новый товар / услуга</h2>
        <button type="button" class="btn btn--ghost btn--sm" data-action="prod-new">${icon('plus')}Новая позиция</button></div>
      <div class="field-grid field-grid--3">
        <label class="field"><span>Тип</span><select name="type">${opts([['product', 'Товар'], ['service', 'Услуга']], 'product')}</select></label>
        <label class="field"><span>Артикул</span><input type="text" name="sku"></label>
        <label class="field"><span>Ед. изм.</span><input type="text" name="unit" placeholder="шт"></label></div>
      <label class="field"><span>Название</span><input type="text" name="name" required></label>
      <label class="field"><span>Категория</span><input type="text" name="category" list="pfCats"></label><datalist id="pfCats" data-live="pc">${D.categoryOptions().map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>
      <div class="field-grid field-grid--4">
        <label class="field"><span>Розница</span><input type="number" name="retailPrice" min="0" step="1" required></label>
        <label class="field"><span>Магазину</span><input type="number" name="storePrice" min="0" step="1"></label>
        <label class="field"><span>Дилеру</span><input type="number" name="dealerPrice" min="0" step="1"></label>
        <label class="field"><span>Закуп</span><input type="number" name="costPrice" min="0" step="1"></label></div>
      <div class="field-grid field-grid--4">
        <label class="field" id="pfStockRow"><span>Остаток</span><input type="number" name="stock" min="0" step="1" value="0"></label>
        <label class="field"><span>Старая цена</span><input type="number" name="oldPrice" min="0" step="1" placeholder="для «Акции»"></label>
        <label class="check"><input type="checkbox" name="isNew">Новинка</label>
        <label class="check"><input type="checkbox" name="featured">На главной</label></div>
      <div class="img-row"><div class="img-preview" id="pfPreview"><span class="ph">${icon('image')}</span></div>
        <div class="stack"><label class="field"><span>Фото по ссылке</span><input type="text" name="imageUrl" inputmode="url" placeholder="https://.../photo.jpg" autocomplete="off"></label><small class="note" id="pfImgHint">Прямая ссылка на картинку или ссылка Google Диска (доступ «Все, у кого есть ссылка»).</small>
          <div class="btn-row"><label class="btn btn--ghost btn--sm file-btn">${icon('upload')}Загрузить файл<input type="file" id="pfImageFile" accept="image/*"></label>
          <button type="button" class="btn btn--ghost btn--sm" data-action="prod-clear-image">${icon('x')}Убрать фото</button></div></div></div>
      <div class="field"><span>Дополнительные фото (листаются в карточке, до 8 всего)</span>
        <textarea name="images" rows="2" placeholder="Ссылки на фото, по одной в строке"></textarea>
        <div class="extra-strip" id="pfExtra"></div>
        <label class="btn btn--ghost btn--sm file-btn" style="align-self:flex-start">${icon('upload')}Добавить фото файлами<input type="file" id="pfImagesFiles" accept="image/*" multiple></label></div>
      <label class="field"><span>Описание</span><textarea name="description" rows="3"></textarea></label>
      <div class="field-grid">
        <label class="field"><span>Название (каз.)</span><input type="text" name="nameKk" placeholder="Необязательно"></label>
        <label class="field"><span>Описание (каз.)</span><textarea name="descriptionKk" rows="2" placeholder="Необязательно"></textarea></label>
      </div>
      <p class="note">Казахское название и описание показываются, когда на сайте выбран язык «ҚАЗ». Если не заполнены — показывается русский текст.</p>
      <p class="note">Если цены магазина и дилера не указаны, они равны рознице. Маржа = цена − закуп.</p>
      <div class="btn-row"><button type="submit" class="btn btn--primary">${icon('check')}Сохранить</button></div>
    </form>
    <section class="panel stack">
      <h2 class="panel__title">Весь каталог одним Excel-файлом</h2>
      <ol class="steps"><li>Скачайте шаблон: в нем колонки и ${SAMPLE_ROWS.length} примеров (товары и услуги).</li><li>Заполните свои позиции: цены для всех ролей, закуп, остаток, ссылку на фото.</li><li>Загрузите файл — новые позиции добавятся, существующие обновятся по ID, артикулу или названию.</li></ol>
      <div class="btn-row">
        <button type="button" class="btn btn--dark btn--sm" data-action="prod-template">${icon('download')}Шаблон с примером .xlsx</button>
        <label class="btn btn--primary btn--sm file-btn">${icon('upload')}Загрузить .xlsx / .csv / .json<input type="file" id="importFile" accept=".xlsx,.xls,.csv,.json,.txt"></label></div>
      <div class="btn-row">
        <button type="button" class="btn btn--ghost btn--sm" data-action="prod-export" data-format="xlsx">${icon('download')}Экспорт .xlsx</button>
        <button type="button" class="btn btn--ghost btn--sm" data-action="prod-export" data-format="csv">${icon('download')}.csv</button>
        <button type="button" class="btn btn--ghost btn--sm" data-action="prod-export" data-format="json">${icon('download')}.json</button></div>
      <button type="button" class="btn btn--ghost btn--sm" data-action="prod-seed" style="align-self:flex-start">${icon('database')}Загрузить каталог с фото (${SAMPLE_ROWS.length} поз.)</button>
    </section>
  </div>
  <section class="panel panel--flush">
    <div class="panel__head"><h2 class="panel__title">Позиции</h2>
      <div class="btn-row"><label class="search" style="min-width:220px">${icon('search')}<input type="search" data-bind="mprod.q" value="${esc(f.q)}" placeholder="Поиск" aria-label="Поиск товаров"></label>
      <div class="seg" data-seg="mprod.type">${segBtns('mprod.type', [['all', 'Все'], ['product', 'Товары'], ['service', 'Услуги']])}</div></div></div>
    <div data-live="pt"><div class="table-wrap">${list.length ? `<table class="table"><thead><tr><th></th><th>Название</th><th class="num">Розница</th><th class="num">Магазин</th><th class="num">Дилер</th><th class="num">Закуп</th><th class="num">Маржа</th><th class="num">Остаток</th><th></th></tr></thead>
      <tbody>${pg.items.map((p) => { const m = p.retailPrice ? ((p.retailPrice - p.costPrice) / p.retailPrice) * 100 : 0; return `<tr>
        <td><div class="thumb">${thumb(p)}</div></td>
        <td><b>${esc(p.name)}</b> ${p.isNew ? '<span class="tag tag--new">Новинка</span>' : ''}${p.featured ? ' <span class="tag">На главной</span>' : ''}<small>${esc([p.type === 'service' ? 'Услуга' : 'Товар', p.sku, p.category].filter(Boolean).join(' · '))}</small></td>
        <td class="num">${money(p.retailPrice)}</td><td class="num">${money(p.storePrice)}</td><td class="num">${money(p.dealerPrice)}</td><td class="num">${money(p.costPrice)}</td>
        <td class="num ${m < 10 ? 'is-debt' : 'is-ok'}">${m.toFixed(0)}%</td>
        <td class="num ${p.type !== 'service' && num(p.stock) <= D.lowStockLimit() ? 'is-debt' : ''}">${p.type === 'service' ? '—' : num(p.stock)}</td>
        <td><div class="actions"><button type="button" class="icon-btn icon-btn--sm" data-action="prod-edit" data-id="${p.id}" aria-label="Изменить">${icon('edit')}</button>
          <button type="button" class="icon-btn icon-btn--sm" data-action="prod-delete" data-id="${p.id}" aria-label="Удалить">${icon('trash')}</button></div></td></tr>`; }).join('')}</tbody></table>`
      : emptyState('package', 'Позиций нет', 'Добавьте товар через форму или загрузите Excel-файл.')}</div>${pagerHTML('mprod', pg)}</div></section>`;
}

function stockBody() {
  const f = S.stock, q = norm(f.q);
  const prods = D.products().filter((p) => p.type !== 'service').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'));
  const rows = D.stockRows().filter((r) => !f.low || r.low);
  const moves = Data.list('movements').filter((m) => !q || norm([m.productName, m.reason, m.byName].join(' ')).includes(q)).sort((a, b) => num(b.at) - num(a.at));
  const pg = paginate(moves, f.page, APP.TABLE_SIZE); f.page = pg.page;
  const low = rows.filter((r) => r.low);
  return `<div class="two-col">
    <form class="panel stack" id="stockForm" novalidate>
      <h2 class="panel__title">Приход, списание, инвентаризация</h2>
      <label class="field"><span>Товар</span><select name="productId" required data-live="ss">${opts(prods.map((p) => [p.id, `${p.name} — остаток ${num(p.stock)}`]), '')}</select></label>
      <div class="field-grid"><label class="field"><span>Операция</span><select name="mode">${opts([['in', 'Приход'], ['out', 'Списание'], ['set', 'Инвентаризация (факт)']], 'in')}</select></label>
        <label class="field"><span>Количество</span><input type="number" name="qty" min="0" step="1" required></label></div>
      <label class="field"><span>Основание</span><input type="text" name="reason" placeholder="Закупка, брак, пересчет"></label>
      <div class="btn-row"><button type="submit" class="btn btn--primary">${icon('check')}Провести</button></div>
    </form>
    <section class="panel stack" data-live="sl"><h2 class="panel__title">Мало на складе (${low.length})</h2>
      ${low.length ? `<div class="hbars">${low.slice(0, 12).map((r) => `<div class="hbar"><div class="hbar__head"><span>${esc(r.name)}</span><b class="is-debt">${r.stock}</b></div></div>`).join('')}</div>` : '<p class="muted">Все позиции выше порога.</p>'}
      <p class="note">Порог задается в настройках: сейчас ${D.lowStockLimit()} шт.</p></section>
  </div>
  <section class="panel panel--flush"><div class="panel__head"><h2 class="panel__title">Движение товара</h2>
    <label class="search" style="min-width:240px">${icon('search')}<input type="search" data-bind="stock.q" value="${esc(f.q)}" placeholder="Товар, основание" aria-label="Поиск движений"></label></div>
    <div data-live="sm"><div class="table-wrap">${moves.length ? `<table class="table"><thead><tr><th>Время</th><th>Товар</th><th class="num">Изменение</th><th>Основание</th><th>Кто</th></tr></thead>
      <tbody>${pg.items.map((m) => `<tr><td>${fmtDateTime(m.at)}</td><td>${esc(m.productName)}</td><td class="num ${num(m.qty) < 0 ? 'is-debt' : 'is-ok'}">${num(m.qty) > 0 ? '+' : ''}${num(m.qty)}</td><td>${esc(m.reason)}</td><td>${esc(m.byName || '')}</td></tr>`).join('')}</tbody></table>`
      : emptyState('history', 'Движений нет', 'Здесь фиксируются продажи, выдачи, приходы и списания.')}</div>${pagerHTML('stock', pg)}</div></section>`;
}

function settingsBody() {
  const s = Data.settings;
  return `<div class="two-col"><form class="panel stack" id="settingsForm">
      <h2 class="panel__title">Настройки компании</h2>
      <label class="field"><span>Название компании</span><input type="text" name="companyName" value="${esc(s.companyName || APP.BRAND)}"></label>
      <label class="field"><span>Телефон в шапке сайта</span><input type="tel" name="phone" value="${esc(s.phone || APP.PHONE_DEFAULT)}" placeholder="+7 707 777 9618"></label>
      <label class="field"><span>WhatsApp компании (куда приходят заказы)</span><input type="tel" name="whatsapp" value="${esc(s.whatsapp || APP.WHATSAPP_DEFAULT)}" placeholder="77077779618"></label>
      <label class="field"><span>Адрес</span><input type="text" name="address" value="${esc(s.address || '')}"></label>
      <label class="field"><span>Часы работы</span><input type="text" name="hours" value="${esc(s.hours || '')}" placeholder="Пн–Сб 9:00–19:00"></label>
      <label class="field"><span>Порог «мало на складе», шт.</span><input type="number" name="lowStock" min="0" value="${num(s.lowStock) || APP.LOW_STOCK}"></label>
      <h3>Страницы меню на главной</h3>
      <label class="field"><span>О компании</span><textarea name="aboutText" rows="4" placeholder="Кто вы, что производите и продаете">${esc(s.aboutText || '')}</textarea></label>
      <label class="field"><span>Сервис и гарантии</span><textarea name="serviceText" rows="4" placeholder="Гарантия, ремонт, обслуживание">${esc(s.serviceText || '')}</textarea></label>
      <label class="field"><span>Доставка</span><textarea name="deliveryText" rows="4" placeholder="Самовывоз, доставка по городу, сроки, стоимость">${esc(s.deliveryText || '')}</textarea></label>
      <h3>Те же страницы на казахском (для языка «ҚАЗ»)</h3>
      <label class="field"><span>Компания туралы</span><textarea name="aboutTextKk" rows="3">${esc(s.aboutTextKk || '')}</textarea></label>
      <label class="field"><span>Сервис және кепілдік</span><textarea name="serviceTextKk" rows="3">${esc(s.serviceTextKk || '')}</textarea></label>
      <label class="field"><span>Жеткізу</span><textarea name="deliveryTextKk" rows="3">${esc(s.deliveryTextKk || '')}</textarea></label>
      <p class="note">Страница «Контакты» собирается из телефона, WhatsApp, адреса и часов работы.</p>
      <div class="btn-row"><button type="submit" class="btn btn--primary">${icon('check')}Сохранить</button></div></form>
    <section class="panel stack" data-live="sc"><h2 class="panel__title">Подключение</h2>
      <div class="status-line"><span class="dot ${Data.isLive() ? 'dot--ok' : ''}"></span><b>${Data.isLive() ? 'Firebase подключен (LIVE)' : Data.isDemo() ? 'Демо-режим: данные в этом браузере' : 'Ошибка подключения'}</b></div>
      ${Data.error ? `<p class="note">${esc(Data.error)}</p>` : ''}
      ${Data.isDemo() ? `<p class="muted">Чтобы включить общий учет для всех устройств, заполните <code>js/config.js</code> (инструкция в README.md).</p>
        <button type="button" class="btn btn--danger btn--sm" data-action="demo-reset" style="align-self:flex-start">${icon('trash')}Сбросить демо-данные</button>` : `<p class="muted">Вы вошли как ${esc((Data.profile || {}).email || '')}.</p>`}
    </section></div>`;
}

/* ------------------------------ Категории ------------------------------ */
const catFiles = {};
function categoriesBody() {
  const meta = Data.settings.categories || {};
  const counts = {};
  const firstImg = {};
  Data.list('products').forEach((p) => {
    const c = String(p.category || '').trim();
    if (!c) return;
    counts[c] = (counts[c] || 0) + 1;
    if (!firstImg[c]) firstImg[c] = D.productImages(p)[0] || '';
  });
  const names = D.allCategories();
  return `<section class="panel stack">
    <div class="panel__head"><h2 class="panel__title">Категории</h2>
      <div class="btn-row"><button type="button" class="btn btn--primary btn--sm" data-action="cat-add">${icon('plus')}Добавить категорию</button></div></div>
    <p class="muted">Здесь можно добавить, переименовать и удалить категорию, задать название на казахском, картинку плитки, порядок и видимость. При переименовании все товары категории переносятся автоматически. Плитка на главной появляется, когда в категории есть хотя бы один товар.</p>
    ${names.length ? `<div class="table-wrap"><table class="table" id="catTable"><thead><tr><th>Картинка</th><th>Категория</th><th>Название (каз.)</th><th class="num">Позиций</th><th>Ссылка на картинку или файл</th><th>Порядок</th><th>Показывать</th><th></th></tr></thead>
      <tbody>${names.map((n, i) => { const m = meta[n] || {}; const img = m.imageUrl || firstImg[n] || ''; return `<tr data-cat-row="${esc(n)}">
        <td><div class="thumb thumb--lg" data-cat-preview>${img ? `<img src="${esc(normalizeImageUrl(img))}" alt="" referrerpolicy="no-referrer" data-fallback="package">` : `<span class="ph">${icon('image')}</span>`}</div></td>
        <td><b data-no-i18n>${esc(n)}</b>${m.imageUrl ? '' : img ? '<small>фото первого товара</small>' : '<small>без картинки</small>'}</td>
        <td><input type="text" data-cat-kk value="${esc(m.nameKk || '')}" placeholder="қазақша" style="min-width:140px"></td>
        <td class="num">${counts[n] || 0}</td>
        <td><div class="stack" style="gap:6px;min-width:220px"><input type="text" inputmode="url" data-cat-url value="${esc(String(m.imageUrl || '').startsWith('data:') ? '' : m.imageUrl || '')}" placeholder="https://...">
          <label class="btn btn--ghost btn--sm file-btn" style="align-self:flex-start">${icon('upload')}Файл<input type="file" accept="image/*" data-cat-file="${esc(n)}"></label></div></td>
        <td><input type="number" data-cat-order value="${m.order != null && m.order !== '' ? num(m.order) : i + 1}" style="width:80px"></td>
        <td><label class="check"><input type="checkbox" data-cat-show ${m.hidden ? '' : 'checked'}>Да</label></td>
        <td><div class="btn-row" style="flex-wrap:nowrap"><button type="button" class="btn btn--ghost btn--sm" data-action="cat-rename" data-cat="${esc(n)}" title="Переименовать">${icon('edit')}</button>
          <button type="button" class="btn btn--ghost btn--sm" data-action="cat-delete" data-cat="${esc(n)}" title="Удалить">${icon('trash')}</button></div></td>
      </tr>`; }).join('')}</tbody></table></div>
      <div class="btn-row"><button type="button" class="btn btn--primary" data-action="cats-save">${icon('check')}Сохранить категории</button></div>`
      : emptyState('package', 'Категорий пока нет', 'Нажмите «Добавить категорию» или укажите категорию у товаров.')}
  </section>`;
}
export function onCategoryFile(input) {
  const f = input.files[0];
  if (!f) return;
  if (!/^image\//.test(f.type)) { toast('Выберите изображение', 'error'); return; }
  catFiles[input.dataset.catFile] = f;
  const row = input.closest('[data-cat-row]');
  row.querySelector('[data-cat-preview]').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
}
export function onCategoryUrl(input) {
  const row = input.closest('[data-cat-row]');
  const v = normalizeImageUrl(input.value);
  row.querySelector('[data-cat-preview]').innerHTML = v ? `<img src="${esc(v)}" alt="" referrerpolicy="no-referrer" data-fallback="package">` : `<span class="ph">${icon('image')}</span>`;
}
async function saveCategories() {
  const meta = Object.assign({}, Data.settings.categories || {});
  const rows = Array.from(document.querySelectorAll('[data-cat-row]'));
  for (const row of rows) {
    const name = row.dataset.catRow;
    const prev = meta[name] || {};
    let imageUrl = normalizeImageUrl(row.querySelector('[data-cat-url]').value);
    if (!imageUrl && String(prev.imageUrl || '').startsWith('data:')) imageUrl = prev.imageUrl;
    if (catFiles[name]) { imageUrl = await Data.uploadImage(catFiles[name]); delete catFiles[name]; }
    meta[name] = { imageUrl: imageUrl || '', order: num(row.querySelector('[data-cat-order]').value), hidden: !row.querySelector('[data-cat-show]').checked, nameKk: (row.querySelector('[data-cat-kk]').value || '').trim(), deleted: false };
  }
  await Svc.saveSettings({ categories: meta });
  toast('Категории сохранены', 'ok');
}
Actions['cats-save'] = () => saveCategories();
/** Полностью перерисовать вкладку категорий после изменения списка */
const redrawCats = () => { const h = $('#manageBody'); if (h) h.dataset.tab = ''; App.renderView(); };
Actions['cat-add'] = async () => {
  const v = await formDialog('Новая категория', `<label class="field"><span>Название</span><input type="text" name="name" required placeholder="например: Ворота, калитки"></label>
    <label class="field"><span>Название на казахском</span><input type="text" name="nameKk" placeholder="необязательно"></label>`, 'Добавить');
  if (!v) return;
  try { await Svc.addCategory(v.name, v.nameKk); redrawCats(); toast('Категория добавлена', 'ok'); } catch (e) { toast(e.message, 'error'); }
};
Actions['cat-rename'] = async (el) => {
  const from = el.dataset.cat;
  const v = await formDialog('Переименовать категорию', `<label class="field"><span>Новое название</span><input type="text" name="name" value="${esc(from)}" required></label>
    <p class="muted">Все товары категории «${esc(from)}» будут перенесены. Если такая категория уже есть — категории объединятся.</p>`, 'Сохранить');
  if (!v || !String(v.name || '').trim() || v.name.trim() === from) return;
  try { const n = await Svc.renameCategory(from, v.name); redrawCats(); toast(`Готово, перенесено позиций: ${n}`, 'ok'); } catch (e) { toast(e.message, 'error'); }
};
Actions['cat-delete'] = async (el) => {
  const name = el.dataset.cat;
  const cnt = Data.list('products').filter((p) => String(p.category || '').trim() === name).length;
  if (!cnt) {
    if (!(await confirmDialog('Удалить категорию?', `Категория «${name}» пустая.`, 'Удалить'))) return;
    try { await Svc.deleteCategory(name); redrawCats(); toast('Категория удалена', 'ok'); } catch (e) { toast(e.message, 'error'); }
    return;
  }
  const others = D.allCategories().filter((c) => c !== name);
  const v = await formDialog('Удалить категорию', `<p>В категории «${esc(name)}» ${cnt} поз. Куда их перенести?</p>
    <label class="field"><span>Перенести в</span><select name="to" required>${others.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></label>`, 'Перенести и удалить');
  if (!v || !v.to) return;
  try { await Svc.deleteCategory(name, v.to); redrawCats(); toast('Категория удалена, товары перенесены', 'ok'); } catch (e) { toast(e.message, 'error'); }
};

function auditBody() {
  const list = Data.list('audit').sort((a, b) => num(b.at) - num(a.at));
  const pg = paginate(list, S.audit.page, APP.TABLE_SIZE); S.audit.page = pg.page;
  return `<section class="panel panel--flush" data-live="au"><div class="panel__head"><h2 class="panel__title">Журнал действий администраторов</h2></div><div class="table-wrap">
    ${list.length ? `<table class="table"><thead><tr><th>Время</th><th>Кто</th><th>Действие</th></tr></thead><tbody>${pg.items.map((a) => `<tr><td>${fmtDateTime(a.at)}</td><td>${esc(a.byName || '')}</td><td>${esc(a.details)}</td></tr>`).join('')}</tbody></table>` : emptyState('history', 'Журнал пуст', 'Здесь фиксируются смены ролей, документы, склад и настройки.')}
    </div>${pagerHTML('audit', pg)}</section>`;
}

Views.manage = {
  shell() {
    return `<div class="view-head"><div><h1>Управление</h1><p class="muted">Пользователи и роли, товары, склад, настройки компании, журнал.</p></div></div>
      <div class="subtabs" data-seg="manage.tab">${segBtns('manage.tab', SUBTABS)}</div>
      <div id="manageBody" class="stack"></div>`;
  },
  body() {
    const tab = S.manage.tab;
    const host = $('#manageBody');
    const html = tab === 'users' ? usersBody() : tab === 'products' ? productsBody() : tab === 'categories' ? categoriesBody() : tab === 'stock' ? stockBody() : tab === 'settings' ? settingsBody() : auditBody();
    if (host.dataset.tab === tab && host.children.length) {
      // Обновляем только живые области, формы и поля поиска сохраняются
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      tmp.querySelectorAll('[data-live]').forEach((n) => {
        const cur = host.querySelector(`[data-live="${n.dataset.live}"]`);
        if (!cur) return;
        const val = cur.tagName === 'SELECT' ? cur.value : null;
        cur.replaceWith(n);
        if (val != null && [...n.options].some((o) => o.value === val)) n.value = val;
      });
      return;
    }
    host.dataset.tab = tab;
    host.innerHTML = html;
    if (tab === 'products') fillProductForm(S.mprod.editId ? D.product(S.mprod.editId) : null);
  },
};

/* ------------------------------ Форма товара --------------------------- */
let previewSeq = 0;
function setPreview(src, raw) {
  const el = $('#pfPreview');
  const hint = $('#pfImgHint');
  if (!el) return;
  const seq = ++previewSeq;
  el.classList.remove('is-bad');
  if (!src) { el.innerHTML = `<span class="ph">${icon('image')}</span>`; if (hint) { hint.textContent = 'Прямая ссылка на картинку или ссылка Google Диска (доступ «Все, у кого есть ссылка»).'; hint.classList.remove('is-debt'); } return; }
  el.innerHTML = `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">`;
  if (src.startsWith('data:') || src.startsWith('blob:')) return;
  if (hint) { hint.textContent = 'Проверяю картинку...'; hint.classList.remove('is-debt'); }
  probeImage(src).then((ok) => {
    if (seq !== previewSeq || !hint) return;
    if (ok) { hint.textContent = src !== String(raw || '').trim() ? 'Картинка найдена. Ссылка исправлена автоматически.' : 'Картинка найдена.'; hint.classList.remove('is-debt'); }
    else { el.classList.add('is-bad'); el.innerHTML = `<span class="ph">${icon('alert')}</span>`; hint.textContent = 'Картинка по ссылке не открывается. ' + imageUrlHint(raw || src); hint.classList.add('is-debt'); }
  });
}
export function syncProductType() { const f = $('#productForm'); if (f) $('#pfStockRow').hidden = f.type.value === 'service'; }
export function fillProductForm(p) {
  const f = $('#productForm');
  if (!f) return;
  f.reset();
  S.mprod.editId = p ? p.id : null;
  S.mprod.imageFile = null;
  f.dataset.image = p ? p.imageUrl || '' : '';
  $('#pfTitle').textContent = p ? 'Редактирование: ' + p.name : 'Новый товар / услуга';
  if (p) {
    f.type.value = p.type === 'service' ? 'service' : 'product';
    ['sku', 'unit', 'name', 'category', 'description', 'nameKk', 'descriptionKk'].forEach((k) => { f[k].value = p[k] || ''; });
    ['retailPrice', 'storePrice', 'dealerPrice', 'costPrice', 'stock'].forEach((k) => { f[k].value = num(p[k]); });
    f.isNew.checked = Boolean(p.isNew); f.featured.checked = Boolean(p.featured);
    f.imageUrl.value = String(p.imageUrl || '').startsWith('data:') ? '' : p.imageUrl || '';
    f.oldPrice.value = num(p.oldPrice) || '';
  }
  const extras = (p && Array.isArray(p.images)) ? p.images : [];
  f.images.value = extras.filter((u) => !String(u).startsWith('data:')).join('\n');
  S.mprod.extraData = extras.filter((u) => String(u).startsWith('data:'));
  S.mprod.extraFiles = [];
  renderExtra();
  setPreview(p && p.imageUrl, p && p.imageUrl);
  syncProductType();
}

/* Дополнительные фото: ссылки из поля, ранее загруженные и новые файлы */
function renderExtra() {
  const box = $('#pfExtra');
  const f = $('#productForm');
  if (!box || !f) return;
  const urls = parseImageList(f.images.value, 20);
  const items = [
    ...urls.map((src, i) => ({ src, kind: 'url', i })),
    ...(S.mprod.extraData || []).map((src, i) => ({ src, kind: 'data', i })),
    ...(S.mprod.extraFiles || []).map((file, i) => ({ src: URL.createObjectURL(file), kind: 'file', i })),
  ];
  box.innerHTML = items.map((x) => `<div class="extra-strip__item"><img src="${esc(x.src)}" alt="" referrerpolicy="no-referrer" data-fallback="alert">
    <button type="button" data-action="extra-remove" data-kind="${x.kind}" data-i="${x.i}" aria-label="Убрать фото">${icon('x')}</button></div>`).join('');
  const total = items.length + 1;
  if (total > 8) toast(`Всего фото ${total}, сохранятся первые 8`, 'warn');
}
export function onExtraFiles(files) {
  const list = Array.from(files || []).filter((f) => /^image\//.test(f.type));
  S.mprod.extraFiles = [...(S.mprod.extraFiles || []), ...list];
  renderExtra();
}
Actions['extra-remove'] = (el) => {
  const i = num(el.dataset.i);
  if (el.dataset.kind === 'url') {
    const f = $('#productForm');
    const urls = parseImageList(f.images.value, 20);
    urls.splice(i, 1);
    f.images.value = urls.join('\n');
  } else if (el.dataset.kind === 'data') S.mprod.extraData.splice(i, 1);
  else S.mprod.extraFiles.splice(i, 1);
  renderExtra();
};
export function onProductInput(t) {
  if (t.name === 'imageUrl') { clearTimeout(onProductInput.t); onProductInput.t = setTimeout(() => setPreview(normalizeImageUrl(t.value) || $('#productForm').dataset.image, t.value), 400); }
  if (t.name === 'type') syncProductType();
  if (t.name === 'images') { clearTimeout(onProductInput.e); onProductInput.e = setTimeout(renderExtra, 500); }
}
export function onProductImage(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) { toast('Выберите изображение', 'error'); return; }
  S.mprod.imageFile = file;
  setPreview(URL.createObjectURL(file));
}
export async function submitProduct(form) {
  const v = (k) => String(form[k].value || '').trim();
  const existing = S.mprod.editId ? D.product(S.mprod.editId) : null;
  const typed = v('imageUrl');
  let imageUrl = typed ? normalizeImageUrl(typed) : form.dataset.image || '';
  if (typed && !S.mprod.imageFile && !(await probeImage(imageUrl))) {
    const go = await confirmDialog('Картинка по ссылке не открывается', imageUrlHint(typed) + '\n\nСохранить товар с этой ссылкой все равно?', 'Сохранить все равно');
    if (!go) return;
  }
  if (S.mprod.imageFile) { toast('Загрузка фото...', 'info', 2000); imageUrl = await Data.uploadImage(S.mprod.imageFile); }
  const uploaded = [];
  for (const file of (S.mprod.extraFiles || []).slice(0, 8)) { toast('Загрузка дополнительных фото...', 'info', 1500); uploaded.push(await Data.uploadImage(file)); }
  let images = [...parseImageList(form.images.value, 20), ...(S.mprod.extraData || []), ...uploaded];
  if (!imageUrl && images.length) imageUrl = images.shift();
  images = images.filter((u) => u !== imageUrl).slice(0, 7);
  await Svc.saveProduct({
    type: form.type.value, sku: v('sku'), unit: v('unit'), name: v('name'), category: v('category'), description: v('description'), nameKk: v('nameKk'), descriptionKk: v('descriptionKk'),
    retailPrice: v('retailPrice'), storePrice: v('storePrice'), dealerPrice: v('dealerPrice'), costPrice: v('costPrice'), stock: v('stock'),
    isNew: form.isNew.checked, featured: form.featured.checked, imageUrl, images, oldPrice: v('oldPrice'),
  }, existing);
  toast(existing ? 'Позиция обновлена' : 'Позиция добавлена', 'ok');
  fillProductForm(null);
}

export async function importFile(file) {
  if (!file) return;
  const rows = await readTable(file);
  const parsed = rows.map(rowToProduct);
  const valid = parsed.filter(Boolean);
  if (!valid.length) throw new Error('В файле нет строк с названием товара');
  const res = await Svc.importProducts(valid);
  toast(`Импорт: новых ${res.created}, обновлено ${res.updated}${parsed.length - valid.length ? `, пропущено ${parsed.length - valid.length}` : ''}`, 'ok', 6000);
}

function exportCatalog(format) {
  const list = D.products().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'));
  const headers = CATALOG_COLUMNS.map(([, ru]) => ru);
  const rows = list.map(productRow);
  const base = `mir-tachek-katalog-${ymd()}`;
  if (format === 'xlsx') { if (!hasXLSX()) { toast('Библиотека Excel не загрузилась, используйте CSV', 'error'); return; } exportXLSX(base + '.xlsx', [{ name: 'Каталог', headers, rows }]); }
  else if (format === 'csv') download(base + '.csv', toCSV(rows, headers), 'text/csv;charset=utf-8');
  else download(base + '.json', JSON.stringify(list.map(productRow), null, 2), 'application/json');
}

function templateRows() {
  const headers = CATALOG_COLUMNS.map(([, ru]) => ru);
  return { headers, rows: SAMPLE_ROWS.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]]))) };
}

Object.assign(Actions, {
  'prod-new': () => fillProductForm(null),
  'prod-edit': (el) => { fillProductForm(D.product(el.dataset.id)); $('#productForm').scrollIntoView({ behavior: 'smooth' }); },
  'prod-delete': async (el) => {
    const p = D.product(el.dataset.id);
    if (p && await confirmDialog('Удалить позицию?', `«${p.name}» будет удалена из каталога. Проведенные документы сохранятся.`, 'Удалить', true)) { await Svc.deleteProduct(p); toast('Удалено', 'ok'); }
  },
  'prod-clear-image': () => { const f = $('#productForm'); f.imageUrl.value = ''; f.dataset.image = ''; S.mprod.imageFile = null; $('#pfImageFile').value = ''; setPreview(''); },
  'prod-export': (el) => exportCatalog(el.dataset.format),
  'prod-template': () => {
    const t = templateRows();
    if (hasXLSX()) exportXLSX('mir-tachek-shablon-kataloga.xlsx', [{ name: 'Каталог', headers: t.headers, rows: t.rows }, { name: 'Инструкция', headers: ['Колонка', 'Что указывать'], rows: [
      ['ID', 'Оставьте пустым для новых. Для обновления — ID из экспорта'], ['Тип', 'Товар или Услуга'], ['Категория', 'Одна из: ' + APP.CATEGORIES.join('; ') + '. Можно добавить свою'], ['Розница', 'Цена для покупателей'], ['Цена магазина', 'Оптовая цена для магазинов'],
      ['Цена дилера', 'Цена, по которой компания выдает товар дилеру'], ['Закуп', 'Себестоимость — видит только администратор'], ['Остаток', 'Количество на складе (для услуг 0)'],
      ['Новинка', 'да / нет'], ['На главной', 'да / нет — показывать в карусели'], ['Фото (ссылка)', 'Прямая ссылка на изображение https://...'],
    ].map(([a, b]) => ({ 'Колонка': a, 'Что указывать': b })) }]);
    else download('mir-tachek-shablon-kataloga.csv', toCSV(t.rows, t.headers), 'text/csv;charset=utf-8');
  },
  'prod-seed': async () => {
    if (!(await confirmDialog('Загрузить каталог?', `${SAMPLE_ROWS.length} позиций с фото из Google Диска, примерными ценами и описаниями. Совпадающие по артикулу или названию будут обновлены.`, 'Загрузить'))) return;
    const t = templateRows();
    const res = await Svc.importProducts(t.rows.map(rowToProduct).filter(Boolean));
    // порядок плиток примера на главной (если еще не задан)
    const meta = Object.assign({}, Data.settings.categories || {});
    let changed = false;
    APP.CATEGORIES.forEach((c, i) => {
      if (!meta[c]) { meta[c] = { imageUrl: '', order: i + 1, hidden: false }; changed = true; }
    });
    if (changed) await Svc.saveSettings({ categories: meta });
    toast(`Добавлено ${res.created}, обновлено ${res.updated}`, 'ok');
  },
  'user-edit': async (el) => {
    const u = D.userById(el.dataset.id);
    if (!u) return;
    const v = await formDialog('Пользователь', `<label class="field"><span>${u.role === 'store' ? 'Название магазина' : 'Имя и фамилия'}</span><input type="text" name="name" value="${esc(u.name || '')}" required></label>
      <label class="field"><span>Телефон (WhatsApp)</span><input type="tel" name="phone" value="${esc(u.phone || '')}"></label>`, 'Сохранить', esc(u.email || ''));
    if (v) { await Svc.updateUser(u, v); toast('Сохранено', 'ok'); }
  },
  'user-block': async (el) => {
    const u = D.userById(el.dataset.id);
    if (!u) return;
    if (await confirmDialog(u.blocked ? 'Разблокировать пользователя?' : 'Заблокировать пользователя?', `${u.name || u.email}${u.blocked ? '' : '\nОн не сможет оформлять заказы и видеть документы.'}`, u.blocked ? 'Разблокировать' : 'Заблокировать', !u.blocked)) {
      await Svc.setUserBlocked(u, !u.blocked); toast('Готово', 'ok');
    }
  },
  'user-demo-add': async () => {
    const v = await formDialog('Демо-пользователь', `<label class="field"><span>Имя / название</span><input type="text" name="name" required></label>
      <div class="field-grid"><label class="field"><span>Роль</span><select name="role">${opts(ROLE_OPTIONS, 'customer')}</select></label>
      <label class="field"><span>Телефон</span><input type="tel" name="phone"></label></div>`, 'Создать');
    if (v) { await Svc.createDemoUser(v); toast('Пользователь создан', 'ok'); }
  },
  'demo-reset': async () => {
    if (await confirmDialog('Сбросить демо-данные?', 'Все данные в этом браузере будут удалены.', 'Сбросить', true)) { Data.resetDemo(); location.reload(); }
  },
});

export async function changeUserRole(uid, newRole, selectEl) {
  const u = D.userById(uid);
  if (!u) return;
  const label = (ROLES[newRole] || {}).label;
  const warn = newRole === 'admin' ? '\nАдминистратор получит полный доступ: все отчеты, пользователи, цены закупа.' : '';
  if (!(await confirmDialog('Сменить роль?', `${u.name || u.email}: ${ROLES[u.role].label} → ${label}${warn}`, 'Сменить роль', newRole === 'admin'))) { selectEl.value = u.role; return; }
  try { await Svc.setUserRole(u, newRole); toast(`Роль изменена: ${label}`, 'ok'); } catch (e) { selectEl.value = u.role; throw e; }
}

export async function submitStock(form) {
  await Svc.stockOperation({ productId: form.productId.value, mode: form.mode.value, qty: form.qty.value, reason: form.reason.value.trim() });
  form.qty.value = ''; form.reason.value = '';
  toast('Складская операция проведена', 'ok');
}
export async function submitSettings(form) {
  await Svc.saveSettings({
    companyName: form.companyName.value.trim() || APP.BRAND, whatsapp: form.whatsapp.value.replace(/\D/g, ''),
    address: form.address.value.trim(), hours: form.hours.value.trim(), lowStock: num(form.lowStock.value),
    phone: form.phone.value.trim(), aboutText: form.aboutText.value.trim(), serviceText: form.serviceText.value.trim(), deliveryText: form.deliveryText.value.trim(),
    aboutTextKk: form.aboutTextKk.value.trim(), serviceTextKk: form.serviceTextKk.value.trim(), deliveryTextKk: form.deliveryTextKk.value.trim(),
  });
  App.invalidate();
  toast('Настройки сохранены', 'ok');
}
