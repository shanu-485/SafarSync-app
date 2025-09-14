
// src/services/translation.ts
'use server';

import { z } from 'zod';

const TranslationInputSchema = z.object({
  text: z.string(),
  sourceLanguage: z.string(),
  targetLanguage: z.string(),
});

type TranslationInput = z.infer<typeof TranslationInputSchema>;

/**
 * Translates text using the Bhashini API.
 * @param input The text to translate, along with source and target languages.
 * @returns The translated text.
 */
export async function translateText(
  input: TranslationInput
): Promise<string> {
  try {
    const response = await fetch('https://api.bhashini.gov.in/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.BHASHINI_API_KEY}`,
      },
      body: JSON.stringify({
        input: input.text,
        source_language: input.sourceLanguage,
        target_language: input.targetLanguage,
      }),
    });

    if (!response.ok) {
        const errorBody = await response.text();
        console.error("Bhashini API Error:", response.status, errorBody);
        throw new Error(`Bhashini API request failed with status ${response.status}`);
    }

    const data = await response.json();
    
    if (data.translated_text) {
        return data.translated_text;
    }

    // Fallback to original text if translation fails
    return input.text;
  } catch (error) {
    console.error('Error calling Bhashini Translation API:', error);
    // In case of an error (e.g., network issue, invalid key), return the original text
    return input.text;
  }
}
