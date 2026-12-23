// Is this message a clear yes to the bill? Code decides, because "Review
// order" once placed an order: the model took "Checkout" for a yes, and any
// message was accepted. When in doubt the answer is no. That costs the user
// one more tap, while a wrong yes costs them money.

const YES =
  /(?<!\p{L})(?:yes|yeah|yep|yup|ok|okay|sure|confirm|confirmed|proceed|go ahead|go for it|do it|looks good|sounds good|perfect|place (?:it|order|the order|my order)|order it|haan|han|haanji|theek|thik|kar do|kardo|krdo|हाँ|हां|जी|ठीक|कर दो)(?!\p{L})|👍/iu;

// A question, a change, or a request to look at the order again
const NOT_YET =
  /(?<!\p{L})(?:no|nope|not|don'?t|wait|stop|cancel|check ?out|review|show|but|instead|change|swap|add|remove|nahi|nahin|mat|ruko|नहीं|मत|रुको)(?!\p{L})|\?\s*$/iu;

export function isYes(text: string): boolean {
  return YES.test(text) && !NOT_YET.test(text);
}