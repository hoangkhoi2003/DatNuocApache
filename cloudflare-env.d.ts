declare namespace Cloudflare {
  interface Env {
    ADMIN_USERNAME?: string;
    ADMIN_PASSWORD_HASH?: string;
    ADMIN_AUTH_PEPPER?: string;
    LOCAL_DEV_AUTH?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
