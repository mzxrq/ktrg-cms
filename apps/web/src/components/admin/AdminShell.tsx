import type { ReactNode } from "react";
import type { ListMeta } from "@/lib/admin/lists/config";
import { AdminProfileMenu } from "./AdminProfileMenu";
import { AdminFrame, SidebarToggle } from "./AdminFrame";
import { AdminRail, AdminSectionPanel } from "./AdminRail";
import { PublicSiteLink } from "./PublicSiteLink";
import { AdminNav } from "./AdminNav";
import { AdminCommandPalette } from "./AdminCommandPalette";
import { AdminTooltip } from "./AdminTooltip";

/**
 * Runs before the page paints, so nothing flashes: the admin screens are light unless dark was chosen (a dark device does not
 * count), and data-admin carries the admin look and the chosen density (see useAdminLook, globals.css).
 */
const adminLookScript =
  "var h=document.documentElement;if(!h.dataset.theme)h.dataset.theme='light';var d='compact';try{d=localStorage.getItem('admin-density')==='comfortable'?'comfortable':'compact'}catch(e){}h.dataset.admin=d";

// The frame of every admin page (2026-12-07, user: Supabase style). A wide screen has the icon rail (the site link on top; the
// panel's fold button and who is signed in at its foot) and the open section's panel; a phone has a bar with the menu button.
export function AdminShell({ name, avatarUrl = null, role, lists, metas, children }: { name: string | null; avatarUrl?: string | null; role: "editor" | "admin" | null; lists: { key: string; title: string }[]; metas: ListMeta[]; children: ReactNode }) {
  const isAdmin = role === "admin";
  const profile = <AdminProfileMenu key="profile" name={name} avatarUrl={avatarUrl} role={role} />;
  return (
    <>
    {/* First in the page, so it runs before anything of the admin is painted. Outside AdminFrame (a client component): there
        React rendered it again on the client and warned that a script made there never runs. */}
    <script dangerouslySetInnerHTML={{ __html: adminLookScript }} />
    <AdminFrame
      // Several pieces handed to a client component arrive as a list, so each has a key.
      rail={
        <AdminRail
          lists={lists}
          isAdmin={isAdmin}
          top={[<PublicSiteLink key="site" />, <AdminCommandPalette key="find" lists={lists} metas={metas} isAdmin={isAdmin} />]}
          bottom={[<SidebarToggle key="sidebar" />, profile]}
        />
      }
      panel={<AdminSectionPanel lists={lists} isAdmin={isAdmin} />}
      bar={[
        <AdminNav key="nav" lists={lists} isAdmin={isAdmin} />,
        <PublicSiteLink key="site" />,
        <div key="profile" className="ml-auto">
          {profile}
        </div>,
      ]}
    >
      <main id="main" className="px-4 py-6 lg:px-8">
        {children}
      </main>
      <AdminTooltip />
    </AdminFrame>
    </>
  );
}
