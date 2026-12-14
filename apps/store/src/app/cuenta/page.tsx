import { Account } from "@/components/account";

export const metadata = {
  title: "Mi cuenta",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <Account />
    </div>
  );
}
