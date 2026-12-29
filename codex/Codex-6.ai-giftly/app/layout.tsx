import "@fontsource-variable/manrope";
import "./style.css";
export const metadata = { title: "Giftly — магазин подарков" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
