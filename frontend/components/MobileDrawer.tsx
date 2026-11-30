"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { NavLink as Link } from "./SmartLink";
import { ReactNode, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./MobileDrawer.module.css";
import { openSearch } from "./SearchOverlay";

/** A menu link; an icon, when given, is set before the word. */
export type DrawerLink = { label: string; href: string; icon?: IconName };

/** A photographer behind one of the newest stories. */
export type DrawerPhotographer = { name: string; slug: string };

export function MobileDrawer({
  links,
  recent = [],
  trigger,
}: {
  links: DrawerLink[];
  recent?: DrawerPhotographer[];
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // With a mouse, pressing the open menu's X dismisses the dialog on
  // pointerdown (it counts as outside), then the click lands on the
  // trigger and toggles it open again. Remember a dismiss that started
  // on the trigger and swallow that one click.
  const triggerRef = useRef<HTMLButtonElement>(null);
  const swallowClick = useRef(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        asChild
        ref={triggerRef}
        onClick={(e) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            e.preventDefault();
          }
        }}
      >
        {trigger}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          className={styles.content}
          aria-describedby={undefined}
          onPointerDownOutside={(e) => {
            // The body is pointer-events: none while open, so the target
            // isn't the button; test the press point against it instead.
            const r = triggerRef.current?.getBoundingClientRect();
            const { clientX: x, clientY: y } = e.detail.originalEvent;
            if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
              swallowClick.current = true;
              window.setTimeout(() => (swallowClick.current = false), 600);
            }
          }}
        >
          <Dialog.Title className={styles.srOnly}>Menu</Dialog.Title>
          <nav className={styles.nav} aria-label="Mobile primary">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={styles.link}
                // /random picks on every visit; a prefetch would fix the pick.
                prefetch={link.href === "/random" ? false : undefined}
                onClick={() => setOpen(false)}
              >
                {link.icon ? (
                  <span>
                    <Icon name={link.icon} inline className={styles.icon} />
                    {link.label}
                  </span>
                ) : (
                  link.label
                )}
              </Link>
            ))}
            {/* Closes the menu, then opens the search overlay over the page. */}
            <button
              type="button"
              className={`${styles.link} ${styles.linkButton}`}
              onClick={() => {
                setOpen(false);
                window.setTimeout(openSearch, 0);
              }}
            >
              Search
            </button>
          </nav>
          {recent.length > 0 && (
            <section className={styles.recent} aria-labelledby="drawer-recent">
              <h2 id="drawer-recent" className={styles.recentLabel}>
                Recently published
              </h2>
              <ul className={styles.recentList}>
                {recent.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/artist/${p.slug}`}
                      prefetch={false}
                      className={styles.recentLink}
                      onClick={() => setOpen(false)}
                    >
                      {p.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
