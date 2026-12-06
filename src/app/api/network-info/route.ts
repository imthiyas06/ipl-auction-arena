import os from 'node:os';
import { NextResponse } from 'next/server';

function getLanIpv4Candidates(): string[] {
  const nets = os.networkInterfaces();
  const candidates: Array<{ ip: string; score: number }> = [];

  for (const [ifaceName, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const lower = ifaceName.toLowerCase();
      let score = 1;
      if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) {
        score = 10;
      } else if (lower.includes('ethernet') && !lower.includes('vethernet') && !lower.includes('virtual')) {
        score = 8;
      } else if (
        lower.includes('vethernet') ||
        lower.includes('docker') ||
        lower.includes('wsl') ||
        lower.includes('vmware') ||
        lower.includes('virtualbox') ||
        lower.includes('tailscale')
      ) {
        score = -5;
      }
      if (addr.address.startsWith('192.168.')) {
        score += 4;
      } else if (addr.address.startsWith('10.') || addr.address.startsWith('172.')) {
        score += 2;
      }
      candidates.push({ ip: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.ip);
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const hostHeader = request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host;
  const proto = request.headers.get('x-forwarded-proto') || reqUrl.protocol.replace(':', '') || 'http';

  const isLocalHostHeader =
    hostHeader.startsWith('localhost') ||
    hostHeader.startsWith('127.0.0.1') ||
    hostHeader.startsWith('[::1]');

  const envSite = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '');
  const vercelSite = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;

  const port = reqUrl.port || (proto === 'https' ? '' : '3000');
  const lanIps = getLanIpv4Candidates();
  const lanUrls = lanIps.map((ip) => `http://${ip}${port ? `:${port}` : ''}`);
  const lanUrl = lanUrls[0] || null;

  let shareBaseUrl = `${proto}://${hostHeader}`;
  let mode: 'cloud' | 'lan' | 'localhost' = isLocalHostHeader ? 'localhost' : 'cloud';

  if (envSite) {
    shareBaseUrl = envSite;
    mode = 'cloud';
  } else if (!isLocalHostHeader) {
    shareBaseUrl = `${proto}://${hostHeader}`;
    mode = 'cloud';
  } else if (vercelSite) {
    shareBaseUrl = vercelSite;
    mode = 'cloud';
  } else if (isLocalHostHeader && lanUrl) {
    shareBaseUrl = lanUrl;
    mode = 'lan';
  }

  return NextResponse.json({
    shareBaseUrl,
    lanUrl,
    lanUrls,
    mode,
    isLocalhostOnly: mode === 'localhost',
  });
}
