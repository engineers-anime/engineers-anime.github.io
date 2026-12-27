const origin = 'https://techbookfest.org'
const organizationId = 'h9UJDj59nXuDMYAw0LkVSd'
export const shopUrl = `${origin}/organization/${organizationId}`

interface Book {
  databaseID: string
  name: string
  description: string
  coverImage: { url: string } | null
  ebook: { price: number } | null
}

const query = `
  query Books($id: ID!) {
    organization(id: $id) {
      products(first: 50, criteria: { routeAndOrderBy: { route: MARKET, orderBy: CREATED_AT_DESC } }) {
        edges {
          node {
            databaseID
            name
            description
            coverImage { url }
            ebook: productVariant(kind: MARKET_EBOOK) { price }
          }
        }
      }
    }
  }
`

async function fetchBooks(): Promise<Book[]> {
  // 技術書典オンラインマーケットと同じセッションで書籍一覧を取得する
  const page = await fetch(shopUrl, { signal: AbortSignal.timeout(10000) })
  const cookie = page.headers
    .getSetCookie()
    .find((value) => value.startsWith('XSRF-TOKEN='))
    ?.split(';')[0]
  if (!page.ok) throw new Error(`TechBookFest session HTTP ${page.status}`)
  if (!cookie) throw new Error('Missing TechBookFest XSRF token')

  const response = await fetch(`${origin}/api/graphql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-XSRF-TOKEN': decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)),
    },
    body: JSON.stringify({ query, variables: { id: `Organization:${organizationId}` } }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`TechBookFest HTTP ${response.status}`)
  const result = await response.json()
  const edges: { node: Book }[] = result.data?.organization?.products?.edges
  if (result.errors?.length) throw new Error(`TechBookFest GraphQL: ${result.errors[0].message}`)
  if (!Array.isArray(edges)) throw new Error('Invalid TechBookFest response')
  return edges.map(({ node }) => node)
}

export const books = (await fetchBooks()).map((book) => ({
  title: book.name,
  price: book.ebook?.price,
  description: book.description,
  image: book.coverImage ? new URL(book.coverImage.url, origin).href : undefined,
  url: `${origin}/product/${book.databaseID}`,
}))
