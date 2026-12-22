import { useState } from 'react';
import { validateForm } from '../utils/validation';

/** Form değerleri, hataları ve alan bağlama. */
export const useForm = (initial, schema = {}) => {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  return {
    form,
    setField,
    /** <Input {...field('name')} /> */
    field: (name) => ({
      value: form[name] ?? '',
      onChange: (e) => setField(name, e.target.value),
      error: errors[name]
    }),
    toggle: (name, item) => setField(name, form[name].includes(item)
      ? form[name].filter((x) => x !== item)
      : [...form[name], item]),
    reset: (values) => { setForm(values); setErrors({}); },
    validate: () => {
      const found = validateForm(form, schema);
      setErrors(found);
      return Object.keys(found).length === 0;
    },
    errors
  };
};
