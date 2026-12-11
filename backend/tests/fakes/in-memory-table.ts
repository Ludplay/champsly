import type { Attributes, CreationAttributes, Model, ModelStatic } from 'sequelize';

type ModelWithId = Model & { id: number };

// One table's rows, stored as built (never saved) model instances with auto-incremented ids.
export class InMemoryTable<TModel extends ModelWithId> {
    private modelClass: ModelStatic<TModel>;
    private rows = new Map<number, TModel>();
    private nextId = 1;

    constructor(modelClass: ModelStatic<TModel>) {
        this.modelClass = modelClass;
    }

    insert(data: CreationAttributes<TModel>): TModel {
        const givenId = (data as { id?: number }).id;
        const id = givenId ?? this.nextId;
        this.nextId = Math.max(this.nextId, id + 1);

        const recordWithId = { ...data, id } as CreationAttributes<TModel>;
        const row = this.modelClass.build(recordWithId);
        this.rows.set(id, row);

        return row;
    }

    findById(id: number): TModel | null {
        return this.rows.get(id) ?? null;
    }

    all(): TModel[] {
        return [...this.rows.values()];
    }

    where(predicate: (row: TModel) => boolean): TModel[] {
        return this.all().filter(predicate);
    }

    update(id: number, data: Partial<CreationAttributes<TModel>>): TModel | null {
        const row = this.findById(id);

        if (!row) {
            return null;
        }

        row.set(data as Partial<Attributes<TModel>>);

        return row;
    }

    remove(id: number): number {
        const wasDeleted = this.rows.delete(id);

        return wasDeleted ? 1 : 0;
    }
}

export function notImplemented(methodName: string): never {
    throw new Error(`${methodName} is not implemented in the in-memory fake`);
}
