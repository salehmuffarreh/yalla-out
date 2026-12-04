// Starts the server:  npm start   (or  npm run dev  to auto-restart on changes)

const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`Yalla Out API running on http://localhost:${config.port}`);
  console.log(`Test website:            http://localhost:${config.port}/test`);
});
