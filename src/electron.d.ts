type IntakeStoreData = {
  meals: unknown[];
  templates: unknown[];
  weights: Record<string, number>;
};

interface Window {
  intakeStore?: {
    load: () => Promise<Partial<IntakeStoreData>>;
    save: (data: IntakeStoreData) => Promise<boolean>;
  };
}
