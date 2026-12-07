/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: '/supabase/:path*',
        destination: 'https://zdpglapdbnelmepsrmo.supabase.co/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
