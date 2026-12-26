/** "Đà Nẵng" → "Da Nang". Other letters with marks lose them too; letters that don't come apart are spelled out. */
const LETTERS: Record<string, string> = { đ: "d", Đ: "D", ł: "l", Ł: "L", ø: "o", Ø: "O", ß: "ss", æ: "ae", Æ: "AE", œ: "oe", Œ: "OE", ð: "d", Ð: "D", þ: "th", Þ: "Th", ı: "i" };

export const removeDiacritics = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐłŁøØßæÆœŒðÐþÞı]/g, (c) => LETTERS[c]).normalize("NFC");
