import './style.css'
export const metadata={title:'SupaBots · Bring your bot',description:'Name your lightning bot, meet your teammates and fix a real bug together.',openGraph:{title:'SupaBots',description:'One QR. Three bots. One bug to fix together.'}}
export const viewport={width:'device-width',initialScale:1,themeColor:'#101211'}
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
