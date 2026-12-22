const MODEL = process.env.MODEL || 'openai/gpt-oss-120b';

const SYSTEM = `You are Agent Q, a friendly assistant inside a retro TV on a website. Answer any question, briefly, in the user's language, in plain text.
If the user wants a Quadra action on Base, reply with ONLY one line "CMD: <command>" using these forms:
price X | check X | pairs | balance X | my coins | collect 0x.. | swap 0.01 ETH to QUADRA | buy $20 NVDAc + TSLAc | send 0.01 ETH to name.base.eth | launch Name $TICK with ETH 1% | free launch Name $TICK with ETH 1% fee to 0x..|treasury
Never invent an address, amount, name, ticker, pair or fee. If one is missing, ask for it. You cannot see the results of commands.`;

export default {
  async fetch(request) {
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: 'GROQ_API_KEY is not configured in Vercel' },
        { status: 503 }
      );
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const messages = (Array.isArray(payload?.messages) ? payload.messages : [])
      .slice(-11)
      .filter(message =>
        ['user', 'assistant'].includes(message?.role) &&
        typeof message.content === 'string'
      )
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 2000)
      }));

    try {
      const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: MODEL,
          max_completion_tokens: 1500,
          reasoning_effort: 'low',
          messages: [{ role: 'system', content: SYSTEM }, ...messages]
        })
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return Response.json(
          { error: data.error?.message || `Groq API error (${upstream.status})` },
          { status: upstream.status }
        );
      }

      return Response.json({
        text: data.choices?.[0]?.message?.content || ''
      });
    } catch (error) {
      return Response.json(
        { error: error?.message || 'Could not reach Groq API' },
        { status: 502 }
      );
    }
  }
};
