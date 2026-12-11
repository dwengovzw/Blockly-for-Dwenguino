/**
 * @license
 * Copyright 2020 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */

import {configureLocalization} from '@lit/localize';
import {sourceLocale, targetLocales, allLocales} from '../../../generated/locale-codes';
import {LanguageCode, languageOrDefault} from '../../../../../shared/constants/languages';

// Every lit-localize locale is one of the shared languages (shared/constants/languages.ts).
const _localesAreLanguages: readonly LanguageCode[] = allLocales;

export const {getLocale, setLocale} = configureLocalization({
  sourceLocale,
  targetLocales,
  // A stable chunk name (locale-<code>.chunk.js): the IDE page loads it with a <script> tag before
  // this bundle, so the locale is ready before the block scripts run (see ide_page.ts).
  loadLocale: (locale: string) =>
    import(/* webpackChunkName: "locale-[request]" */ `../../../generated/locales/${locale}`),
});

/** The language the page's ?lang= asks for, or the default (Dutch). */
export const languageFromUrl = (): LanguageCode =>
  languageOrDefault(new URL(window.location.href).searchParams.get('lang'));

export const setLocaleFromUrl = () => setLocale(languageFromUrl());
