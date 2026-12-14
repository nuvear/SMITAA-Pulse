export const first={chapter:"Chapter 1",title:"Audience reflection",prompt:"After listening to today's session, which of the following best describes your experience?",qs:[
{title:"How AI learns",body:"AI can learn patterns from examples and apply them to new situations. However, a convincing prediction can still be incorrect.",a:"I already knew this and was consciously aware of it."},
{title:"How to use AI responsibly",body:"The quality of an AI assistant's response depends on the model, the context provided, the available tools and the settings. I must verify its response before acting on it.",a:"I already knew this and consciously practised it."}]}
export const options=(a:string)=>[a,"I knew this, but today's session made me more conscious of it.","I learnt this for the first time today."]

export const second = {
  template: "smitaa-chapter-2",
  chapter: "Chapter 2",
  title: first.title,
  prompt: first.prompt,
  qs: [
    {
      title: "How AI generates an answer",
      body: "AI processes language in small pieces called tokens and generates a response by repeatedly predicting the next token. A highly probable continuation can still be factually incorrect.",
      a: "I already knew this and was consciously aware of it."
    },
    {
      title: "How to verify an AI-generated answer",
      body: "An AI assistant may generate an answer, retrieve information from a source or use a computational tool. Before acting on an important answer, I should understand what evidence supports it and verify the relevant details.",
      a: "I already knew this and was consciously aware of it."
    }
  ],
  takeaway: "How did the AI arrive at this answer, and what would convince me that it is correct?"
}
