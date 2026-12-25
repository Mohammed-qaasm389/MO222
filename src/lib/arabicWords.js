const ONES = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة",
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];
const TENS = [
  "",
  "",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون",
];
const HUNDREDS = [
  "",
  "مئة",
  "مئتان",
  "ثلاثمئة",
  "أربعمئة",
  "خمسمئة",
  "ستمئة",
  "سبعمئة",
  "ثمانمئة",
  "تسعمئة",
];

function words(n) {
  const parts = [];
  const group = (value, one, two, few) => {
    if (!value) return;
    if (value === 1) parts.push(one);
    else if (value === 2) parts.push(two);
    else
      parts.push(
        `${words(value)} ${value % 100 >= 3 && value % 100 <= 10 ? few : one}`,
      );
  };
  group(Math.floor(n / 1000000), "مليون", "مليونان", "ملايين");
  group(Math.floor(n / 1000) % 1000, "ألف", "ألفان", "آلاف");
  const rest = n % 1000;
  if (rest >= 100) parts.push(HUNDREDS[Math.floor(rest / 100)]);
  const t = rest % 100;
  if (t && t < 20) parts.push(ONES[t]);
  if (t >= 20)
    parts.push(
      [ONES[t % 10], TENS[Math.floor(t / 10)]].filter(Boolean).join(" و "),
    );
  return parts.join(" و ");
}

// يحوّل مبلغاً بالفلس إلى كتابة عربية (دينار كويتي وفلس)
export function inWords(fils) {
  const value = Math.max(0, Math.floor(Number(fils) || 0));
  const dinar = Math.floor(value / 1000);
  const rest = value % 1000;
  const text = [
    dinar && `${words(dinar)} دينار كويتي`,
    rest && `${words(rest)} فلس`,
  ]
    .filter(Boolean)
    .join(" و ");
  return text || "صفر دينار كويتي";
}
