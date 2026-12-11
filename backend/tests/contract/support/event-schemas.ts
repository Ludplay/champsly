import fs from 'fs';
import path from 'path';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

export const SCHEMAS_DIRECTORY = path.resolve(__dirname, '../../../src/shared/events/schemas');
const SCHEMA_FILE_SUFFIX = '.schema.json';

// allowUnionTypes: nullable fields are declared as ["integer", "null"].
const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
addFormats(ajv);

function topicFromFileName(fileName: string): string {
    return fileName.slice(0, -SCHEMA_FILE_SUFFIX.length);
}

function loadValidators(): Map<string, ValidateFunction> {
    const validators = new Map<string, ValidateFunction>();
    const schemaFileNames = fs.readdirSync(SCHEMAS_DIRECTORY).filter((fileName) => fileName.endsWith(SCHEMA_FILE_SUFFIX));

    schemaFileNames.forEach((fileName) => {
        const schemaPath = path.join(SCHEMAS_DIRECTORY, fileName);
        const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
        const topic = topicFromFileName(fileName);

        validators.set(topic, ajv.compile(schema));
    });

    return validators;
}

const validatorsByTopic = loadValidators();

export function getSchemaTopics(): string[] {
    return [...validatorsByTopic.keys()];
}

export interface SchemaCheck {
    valid: boolean;
    errors: string[];
}

export function checkAgainstSchema(topic: string, envelope: unknown): SchemaCheck {
    const validate = validatorsByTopic.get(topic);

    if (!validate) {
        throw new Error(`No schema file for topic ${topic} in ${SCHEMAS_DIRECTORY}`);
    }

    const valid = validate(envelope);
    const errors = (validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`);

    return { valid, errors };
}
