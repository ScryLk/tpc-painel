import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/legal(.*)',
])

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl

  if (pathname === '/') {
    const { userId } = await auth()
    return NextResponse.redirect(new URL(userId ? '/dashboard' : '/sign-in', req.url))
  }

  if (!isPublicRoute(req)) {
    const signInUrl = new URL('/sign-in', req.url)
    signInUrl.searchParams.set('redirect_url', req.url)
    await auth.protect({ unauthenticatedUrl: signInUrl.toString() })
  }

  if (pathname === '/catalogo') {
    return NextResponse.redirect(new URL('/catalogo/presencial', req.url))
  }

  if (pathname === '/garagem/adicionar') {
    return NextResponse.redirect(new URL('/garagem?add=1', req.url))
  }
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
