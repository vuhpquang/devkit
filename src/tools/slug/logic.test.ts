import { expect, it } from "vitest";
import { removeDiacritics } from "../../lib/diacritics";
import { slugify } from "./logic";

it("removes Vietnamese marks, composed or not", () => {
  expect(removeDiacritics("Đường Nguyễn Huệ, quận 1")).toBe("Duong Nguyen Hue, quan 1");
  expect(removeDiacritics("Nẵng".normalize("NFD"))).toBe("Nang");
  expect(removeDiacritics("Straße Łódź 日本")).toBe("Strasse Lodz 日本");
});
it("makes a slug per line", () => {
  expect(slugify("  Cà phê sữa đá — 25.000đ!\nIt’s Q&A", "-", true)).toBe("ca-phe-sua-da-25-000d\nits-q-and-a");
  expect(slugify("Hà Nội", "_", false)).toBe("Ha_Noi");
});
