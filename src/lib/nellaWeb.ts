import type { NellaSource } from '../data'

export interface WebLookupResult {
  text: string
  source: NellaSource
}

function cleanSearchQuery(raw: string): string {
  return raw
    .replace(
      /^(who is|who was|who are|what is|what was|what are|tell me about|explain|about|search for|search|google|look up|history of|where is|define|know about|kya hai|kaun hai|kaun the|ke baare mein|batao)\s+/i,
      '',
    )
    .replace(/^(the|a|an)\s+/i, '')
    .replace(
      /\s+(के बारे में बताओ|के बारे में|क्या है|क्या होता है|कौन है|कौन थे|कहाँ है|बताइए|बताओ|search|please|in hindi|in english)[?।!]*$/i,
      '',
    )
    .replace(/[?।!]+$/g, '')
    .trim()
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function truncate(text: string, maxChars = 460): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars).replace(/\s+\S*$/, '')}…`
}

export function buildGoogleSearchUrl(rawQuery: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(rawQuery.trim())}`
}

async function queryWikipediaSearch(
  term: string,
  lang: 'en' | 'hi',
): Promise<WebLookupResult | null> {
  const host = lang === 'hi' ? 'https://hi.wikipedia.org' : 'https://en.wikipedia.org'
  const searchUrl = `${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&srlimit=1&format=json&origin=*`

  const searchResp = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) })
  if (!searchResp.ok) return null
  const searchData = (await searchResp.json()) as {
    query?: { search?: Array<{ title: string; snippet?: string }> }
  }
  const top = searchData.query?.search?.[0]
  if (!top?.title) return null

  const sourceName = lang === 'hi' ? 'विकिपीडिया (Hindi)' : 'Wikipedia'
  const fallbackUrl = `${host}/wiki/${encodeURIComponent(top.title.replace(/\s+/g, '_'))}`

  // Try REST summary first for a clean multi-sentence explanation
  try {
    const summaryUrl = `${host}/api/rest_v1/page/summary/${encodeURIComponent(top.title)}`
    const summaryResp = await fetch(summaryUrl, { signal: AbortSignal.timeout(6000) })
    if (summaryResp.ok) {
      const summaryData = (await summaryResp.json()) as {
        title?: string
        extract?: string
        content_urls?: { desktop?: { page?: string } }
      }
      if (summaryData.extract && summaryData.extract.trim().length > 20) {
        return {
          text: truncate(summaryData.extract),
          source: {
            title: summaryData.title || top.title,
            url: summaryData.content_urls?.desktop?.page || fallbackUrl,
            name: sourceName,
          },
        }
      }
    }
  } catch {
    // Fall through to search snippet below
  }

  // Fallback to Wikipedia's search snippet if REST summary was unavailable
  if (top.snippet) {
    return {
      text: truncate(stripHtml(top.snippet)),
      source: {
        title: top.title,
        url: fallbackUrl,
        name: sourceName,
      },
    }
  }

  return null
}

async function queryDuckDuckGo(term: string): Promise<WebLookupResult | null> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(term)}&format=json&no_html=1&skip_disambig=1`
  const resp = await fetch(url, { signal: AbortSignal.timeout(6500) })
  if (!resp.ok) return null
  const data = (await resp.json()) as {
    AbstractText?: string
    AbstractURL?: string
    Heading?: string
    AbstractSource?: string
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>
  }
  if (data.AbstractText) {
    return {
      text: truncate(data.AbstractText),
      source: {
        title: data.Heading || term,
        url: data.AbstractURL || buildGoogleSearchUrl(term),
        name: data.AbstractSource || 'DuckDuckGo',
      },
    }
  }
  const firstTopic = data.RelatedTopics?.find((t) => t.Text && t.FirstURL)
  if (firstTopic?.Text && firstTopic.FirstURL) {
    return {
      text: truncate(firstTopic.Text),
      source: {
        title: term,
        url: firstTopic.FirstURL,
        name: 'DuckDuckGo',
      },
    }
  }
  return null
}

export async function lookupWebAnswer(
  rawQuery: string,
  preferHindi: boolean,
): Promise<WebLookupResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null

  const cleaned = cleanSearchQuery(rawQuery)
  if (cleaned.length < 2) return null

  const isVillageMention = /\b(basdewa|basudewa|बसदेवा|बसुदेवा)\b/i.test(cleaned)
  const candidates = [cleaned]
  if (isVillageMention && !/ballia|बलिया/i.test(cleaned)) {
    candidates.push(`${cleaned} Ballia`)
    candidates.push(preferHindi ? 'चितबड़ा गाँव बलिया' : 'Chitbaragaon Ballia')
  }

  for (const term of candidates) {
    try {
      const primary = await queryWikipediaSearch(term, preferHindi ? 'hi' : 'en')
      if (primary) return primary

      const secondary = await queryWikipediaSearch(term, preferHindi ? 'en' : 'hi')
      if (secondary) return secondary

      const ddg = await queryDuckDuckGo(term)
      if (ddg) return ddg
    } catch {
      // Continue trying next candidate / source
    }
  }

  return null
}
