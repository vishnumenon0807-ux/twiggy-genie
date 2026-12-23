import type { UIMessage } from "ai";

// Common Hindi words typed in English letters. Words that are also English
// ("main", "do", "to", "me", "are", "is") are left out on purpose.
const HINGLISH = new Set(
  (
    "kuch kuchh khana khaana khilao khila khao khaunga peena pilao mujhe muje mera meri mere mujhko hame hume humko hamara " +
    "aap aapka aapke aapko tum tumhara tera apna apne chahiye chahie chaiye chahta chahti karo kardo karna karke krdo kijiye " +
    "dedo dena dijiye dikhao dikha batao bata bolo bhej bhejo bhejdo mangwao mangao mangwana lao laao lana hai hain hoon hun ho tha thi " +
    "nahi nahin nai mat bina aur ya phir fir lekin magar kya kyu kyun kaise kaisa kitna kitne kitni kaun kahan kab yeh ye woh wo isko usko " +
    "ka ki ke ko se mein bhi bas sirf thoda zyada jyada bahut accha acha achha theek thik sahi haan han haanji ji nahiji " +
    "meetha mitha teekha tikha namkeen garam thanda sasta jaldi abhi aaj kal bhai yaar bhook bhookh lagi raha rahi"
  ).split(" ")
);

// Replies that could be either language: keep the language used before them
const NEUTRAL = /^(yes|yeah|yep|ok|okay|no|nope|done|sure|checkout|hi|hello|thanks|\d+|[^\p{L}]+)[.!? ]*$/iu;

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();

// Which language to reply in, decided from what the user typed. The model
// kept answering English messages in Hinglish, so code decides and the
// prompt just states the answer.
export function replyLanguage(messages: UIMessage[]): string {
  const typed = messages.filter((m) => m.role === "user" && !(m.metadata as { picked?: boolean } | undefined)?.picked);
  const said = typed.map(textOf).reverse();
  const text = said.find((t) => t && !NEUTRAL.test(t)) ?? "";

  if (/\p{Script=Devanagari}/u.test(text)) return "Hindi, written in Devanagari script";
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text)) return "the same language as the user's latest message";

  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.some((w) => HINGLISH.has(w))) return "Hinglish (Hindi written in English letters)";
  return "English";
}