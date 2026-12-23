import React from 'react';
import { APP_MARK, APP_NAME } from '../../brand';

/** Uygulama adı; VIP kısmı vurgulu. onDark: koyu zemin için */
export const BrandName = ({ onDark = false }) => (
  <span className="whitespace-nowrap">{APP_NAME.replace(` ${APP_MARK}`, '')} <span className={onDark ? 'text-amber-400' : 'text-amber-600'}>{APP_MARK}</span></span>
);
