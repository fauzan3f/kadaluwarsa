'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { startScroll, stopScroll } from '@/engine';
import { site } from '@/data/site';
import { formatRoleLabel } from '@/lib/format';
import { useAuth } from './providers/AuthProvider';
import { HealthProbe } from './ui/HealthProbe';

const emptySubscribe = () => () => {};

export function Header() {
  const pathname = usePathname();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const { user, isAuthenticated: rawAuth, isOwner: rawOwner, logout } = useAuth();
  const isAuthenticated = hydrated && rawAuth;
  const isOwner = hydrated && rawOwner;
  const [openOnPath, setOpenOnPath] = useState<string | null>(null);
  const openOnPathRef = openOnPath === pathname;
  const setMenuOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(openOnPathRef) : next;
      setOpenOnPath(resolved ? pathname : null);
    },
    [openOnPathRef, pathname]
  );
  const menuOpen = openOnPathRef;
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      startScroll();
      return;
    }
    stopScroll();
    const firstLink = menuPanelRef.current?.querySelector<HTMLElement>('a, button');
    firstLink?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        startScroll();
        menuBtnRef.current?.focus();
      } else if (e.key === 'Tab' && menuPanelRef.current) {
        const items = [
          ...menuPanelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
        ];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      startScroll();
    };
  }, [menuOpen, setMenuOpen]);

  const navItems = site.nav.filter((item) => !item.ownerOnly || isOwner || !isAuthenticated);

  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__left">
            <Link href="/" className="brand-mark">
              <span className="brand-mark__box" aria-hidden="true">
                FEFO
              </span>
              <span className="brand-mark__text draw">{site.brand}</span>
            </Link>
            <div className="site-header__health-desktop">
              <HealthProbe compact />
            </div>
          </div>

          <nav className="site-nav" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link draw"
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="site-header__right">
            {isAuthenticated && user ? (
              <div className="user-pill">
                <span className="user-pill__meta">
                  <strong>{user.full_name}</strong>
                  <span className="mono">{formatRoleLabel(user.role)}</span>
                </span>
                <button type="button" className="btn-outline btn-outline--sm" onClick={logout}>
                  Keluar
                </button>
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary btn-primary--sm" data-fill>
                <span className="btn__fill" aria-hidden="true" />
                <span>Masuk</span>
              </Link>
            )}

            <button
              ref={menuBtnRef}
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? 'Tutup' : 'Menu'}
            </button>
          </div>
        </div>
      </header>

      <nav
        id="mobile-menu"
        ref={menuPanelRef}
        className="mobile-menu"
        aria-label="Navigasi seluler"
        hidden={!menuOpen}
      >
        <div className="mobile-menu__head">
          <span className="mono">{site.brand}</span>
          <button
            type="button"
            className="btn-outline btn-outline--sm"
            onClick={() => {
              setMenuOpen(false);
              startScroll();
              menuBtnRef.current?.focus();
            }}
          >
            Tutup
          </button>
        </div>

        <ul className="mobile-menu__list">
          {navItems.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="mobile-menu__link"
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mobile-menu__foot">
          <HealthProbe />
          {isAuthenticated && user ? (
            <div className="mobile-menu__user">
              <p>
                Masuk sebagai <strong>{user.full_name}</strong> ({formatRoleLabel(user.role)})
              </p>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
              >
                Keluar dari Akun
              </button>
            </div>
          ) : (
            <Link href="/login" className="btn-primary">
              Masuk ke Sistem
            </Link>
          )}
        </div>
      </nav>
    </>
  );
}
