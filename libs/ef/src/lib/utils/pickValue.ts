import { ChangeEvent } from 'react';
import { FieldType } from '../common/types';

export type ValueElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const pickValue = <T extends HTMLInputElement>(event: ChangeEvent<T>) => readElementValue(event.target);

/**
 * Value of a form element as the form stores it: boolean for checkboxes, number for number and range inputs, FileList for
 * file inputs, string otherwise.
 */
export const readElementValue = (element: ValueElement) => {
  if (!(element instanceof HTMLInputElement)) {
    return { value: element.value };
  }

  const { type, value, valueAsDate, valueAsNumber, checked, files } = element;

  if (isDateTargetType(type)) {
    return { value, asDate: valueAsDate ?? undefined };
  }

  if (isNumberTargetType(type)) {
    return { value: valueAsNumber };
  }

  if (isCheckboxTargetType(type)) {
    return { value: checked ? true : false };
  }

  if (isFileTargetValue(type)) {
    return { value, files };
  }

  return { value };
};

const isDateTargetType = (type: string): boolean => {
  switch (type) {
    case 'date':
    case 'time':
    case 'week':
    case 'month':
    case 'datetime-local':
      return true;
    default:
      return false;
  }
};

const isNumberTargetType = (type: string): boolean => {
  switch (type) {
    case 'number':
    case 'range':
      return true;
    default:
      return false;
  }
};

const isCheckboxTargetType = (type: string): boolean => {
  switch (type) {
    case 'checkbox':
      return true;
    default:
      return false;
  }
};

const isFileTargetValue = (type: string): boolean => {
  switch (type) {
    case 'file':
      return true;
    default:
      return false;
  }
};

/** Writes a stored value back to a form element (for fields whose current value lives in the DOM). */
export const writeElementValue = (element: ValueElement, value: FieldType) => {
  if (element instanceof HTMLInputElement && isCheckboxTargetType(element.type)) {
    element.checked = Boolean(value);
    return;
  }

  if (element instanceof HTMLInputElement && isFileTargetValue(element.type)) {
    // A file input can only be cleared from script.
    if (!value) {
      element.value = '';
    }
    return;
  }

  element.value = value instanceof Date ? value.toISOString() : String(value ?? '');
};

/** Reads `readElementValue` into the shape the form stores: files for file inputs, value otherwise. */
export const elementFieldValue = (element: ValueElement): FieldType => {
  const { value, files } = readElementValue(element) as { value: FieldType; files?: FileList | null };
  return files ?? value;
};
