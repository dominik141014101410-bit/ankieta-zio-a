import type { Context } from '@netlify/functions'

const SEGMENT_TO_LIST_ID: Record<string, number> = {
  buyers: 14,
  sellers: 11,
  buyers_and_sellers: 8,
  other: 5
}

type Payload = {
  name?: string
  phone?: string
  email?: string
  location?: string
  interests?: string[]
  otherText?: string
  segment?: keyof typeof SEGMENT_TO_LIST_ID
  language?: string
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  let payload: Payload
  try {
    payload = await req.json()
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { name, phone, email, location, interests = [], otherText = '', segment = 'other', language = 'pl' } = payload

  if (!name || !phone || !email || !location) {
    return Response.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const username = process.env.SMARTEMAILING_USERNAME
  const apiKey = process.env.SMARTEMAILING_API_KEY

  if (!username || !apiKey) {
    console.error('SMARTEMAILING_USERNAME or SMARTEMAILING_API_KEY env var is not set')
    return Response.json({ error: 'Server is not configured' }, { status: 500 })
  }

  const listId = SEGMENT_TO_LIST_ID[segment] ?? SEGMENT_TO_LIST_ID.other
  const [firstName, ...rest] = name.trim().split(/\s+/)

  const body = {
    settings: {
      update: true,
      add_namedays: false,
      skip_invalid_emails: false
    },
    data: [{
      emailaddress: email,
      name: firstName || '',
      surname: rest.join(' '),
      cellphone: phone,
      city: location,
      language,
      contactlists: [{ id: listId, status: 'confirmed' }],
      customfields: [
        { id: 1, value: interests.join(', ') },
        { id: 2, value: segment },
        { id: 3, value: otherText },
        { id: 4, value: language }
      ]
    }]
  }

  const auth = Buffer.from(`${username}:${apiKey}`).toString('base64')

  try {
    const apiResponse = await fetch('https://app.smartemailing.cz/api/v3/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`
      },
      body: JSON.stringify(body)
    })

    const text = await apiResponse.text()

    if (!apiResponse.ok) {
      console.error('Smart Emailing API error:', apiResponse.status, text)
      return Response.json({ error: 'Upstream API error' }, { status: 502 })
    }

    return Response.json({ ok: true })
  } catch (error) {
    console.error('Smart Emailing fetch failed:', error)
    return Response.json({ error: 'Network error' }, { status: 502 })
  }
}

export const config = {
  path: '/.netlify/functions/submit-survey'
}
