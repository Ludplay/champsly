import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildDbSslOptions } from '../../../../src/infra/config/db-ssl-options';

describe('buildDbSslOptions', () => {
    const originalEnv = { ...process.env };
    let tempDir: string;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'db-ssl-'));
    });

    afterEach(() => {
        process.env = { ...originalEnv };
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('returns no options when DB_SSL is not "true"', () => {
        delete process.env.DB_SSL;

        expect(buildDbSslOptions()).toBeUndefined();
    });

    it('throws when DB_SSL is "true" but DB_SSL_CA_PATH is missing', () => {
        process.env.DB_SSL = 'true';
        delete process.env.DB_SSL_CA_PATH;

        expect(() => buildDbSslOptions()).toThrow('DB_SSL_CA_PATH is required when DB_SSL=true');
    });

    it('verifies the server certificate against the CA file', () => {
        const caPath = path.join(tempDir, 'ca.pem');
        const caContent = '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----\n';
        fs.writeFileSync(caPath, caContent);
        process.env.DB_SSL = 'true';
        process.env.DB_SSL_CA_PATH = caPath;

        const expectedOptions = { ssl: { rejectUnauthorized: true, ca: caContent } };

        expect(buildDbSslOptions()).toEqual(expectedOptions);
    });
});
