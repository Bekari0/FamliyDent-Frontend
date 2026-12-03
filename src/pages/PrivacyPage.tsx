import { Container, Heading, Text } from "@/ui-kit";
import { EditorialPageHero } from "../components/shared/editorial-page-hero";

export function PrivacyPage() {
  return (
    <>
      <EditorialPageHero
        title="Политика конфиденциальности"
        description="Редакция на согласовании. Ниже описано, какие сведения передают формы сайта."
      />
      <Container width="readable" className="section-space flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <Heading level={2}>Запись на приём</Heading>
          <Text>Форма передаёт имя и номер телефона. Сведения о враче, услуге и предпочтительной дате передаются, если вы их указали.</Text>
        </section>
        <section className="flex flex-col gap-3">
          <Heading level={2}>Консультация по стоматологическому туризму</Heading>
          <Text>Форма передаёт имя, телефон, электронную почту, страну и выбранную услугу. Имя пользователя в Telegram и комментарий можно указать по желанию.</Text>
        </section>
        <section className="flex flex-col gap-3">
          <Heading level={2}>Обращения</Heading>
          <Text>Сведения из форм нужны для обработки заявки и связи с вами по ней. По вопросам работы сайта можно написать на{" "}
            <a className="underline underline-offset-2" href="mailto:info@familydent.tj">info@familydent.tj</a>.
          </Text>
        </section>
      </Container>
    </>
  );
}
