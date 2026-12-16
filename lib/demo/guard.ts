/** 시연판 문구·입력 검사. 다른 파일을 불러오지 않는다(화면과 시험이 같이 쓴다). */

/** 절대규칙 1·3: 화면에 나가면 안 되는 말 */
const STIGMA = /저소득|지원\s*대상자|취약\s*계층|결손\s*가정|차상위|수급자|수급권자|중위\s*소득|소득\s*인정액/;
export const hasStigma = (s: string) => STIGMA.test(s);

const RRN = /\d{6}\s*[-–]?\s*[1-8]\d{6}/;
const PHONE = /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;

/** 주민등록번호·휴대전화·이메일이 있으면 무엇이 있는지. 없으면 null */
export function findPii(text: string): string | null {
  if (RRN.test(text)) return "주민등록번호";
  if (PHONE.test(text)) return "휴대전화 번호";
  if (EMAIL.test(text)) return "이메일 주소";
  return null;
}
