require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

// DB_SCHEMA is only set for single-database deployments where this API owns
// one non-public schema. Sequelize's Postgres addColumn/removeColumn otherwise
// hard-qualify "public".<table>; the instance-level schema option overrides
// that default. Unset (dedicated-database deployments) keeps the exact legacy
// behavior. Runtime model queries resolve through the role's search_path.
const database = {
  dialect: "postgres",
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  schema: process.env.DB_SCHEMA || undefined
};

module.exports = {
  development: database,
  production: database
};
