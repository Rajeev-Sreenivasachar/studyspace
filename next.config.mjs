import { randomBytes } from 'node:crypto';

// Each deployment gets a consistent server-only fallback key for browser saves.
const deploymentKey = randomBytes(32).toString('hex');

const config = {
  webpack(config, { isServer, webpack }) {
    if (isServer) {
      config.plugins.push(new webpack.DefinePlugin({
        'process.env.SONGILLION_DEPLOY_KEY': JSON.stringify(deploymentKey),
      }));
    }
    return config;
  },
};

export default config;
