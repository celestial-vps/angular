export interface UnitOfMeasure {
  id: string;
  code: string;
  name: string;
  dimension: string;
  active: boolean;
}

export interface UnitConversion {
  id: string;
  fromUnitId: string;
  toUnitId: string;
  factor: number | string;
  fromUnit: UnitOfMeasure;
  toUnit: UnitOfMeasure;
}
