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

export const third = {
  template: "smitaa-chapter-3",
  chapter: "Chapter 3",
  title: first.title,
  prompt: first.prompt,
  qs: [
    {
      title: "The human contribution behind AI",
      body: "AI models learn from vast amounts of data during pre-training. During post-training, human trainers, including subject matter experts, demonstrate good answers, compare alternative responses and provide feedback to improve AI behaviour.",
      a: "I already knew this and was consciously aware of it."
    },
    {
      title: "The limitations of AI knowledge",
      body: "AI's knowledge can be outdated, incomplete or inaccurate. Even information that existed before its knowledge cutoff may be missing. Before relying on an answer, we should consider whether the information could have changed, how widely it was available and the consequences of being wrong.",
      a: "I already knew this and was consciously aware of it."
    }
  ]
}

export const fourth = {
  template: "smitaa-chapter-4",
  chapter: "Chapter 4",
  title: first.title,
  prompt: first.prompt,
  qs: [
    {
      title: "How AI remembers information",
      body: "AI assistants can appear to remember information through three different mechanisms — knowledge acquired during training, preferences saved in application memory, and information available in the current context window.",
      a: "I already knew this and was consciously aware of it."
    },
    {
      title: "The limitations of the context window",
      body: "Even when earlier messages are visible in a conversation, AI may overlook, summarise or lose access to important details. Restating critical information, highlighting the latest changes and starting a fresh conversation with a verified summary can improve the reliability of its answers.",
      a: "I already knew this and was consciously aware of it."
    }
  ]
}

export const fifth = {
  template: "smitaa-chapter-5",
  chapter: "Chapter 5",
  title: first.title,
  prompt: first.prompt,
  qs: [
    {
      title: "The importance of asking well",
      body: "The quality of an AI response depends partly on how clearly we communicate our requirements. Using the CRAFT framework (Context, Role, Ask, Format and Tone), or asking AI to interview us before answering, can help produce more relevant and useful responses.",
      a: "I already knew this and was consciously aware of it."
    },
    {
      title: "Preserving uncertainty and verifying answers",
      body: "Even with a well-written prompt, AI can make assumptions, turn suggestions into decisions or create commitments that nobody made. We should explicitly ask AI to preserve uncertainty, verify important claims against reliable evidence and take responsibility for the final output.",
      a: "I already knew this and was consciously aware of it."
    }
  ]
}
