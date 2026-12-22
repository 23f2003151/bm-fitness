import { SiteNav } from "@/components/navigation/SiteNav";
import { CinematicExperience } from "@/components/cinematic/CinematicExperience";
import { LabSection } from "@/components/sections/LabSection";
import { CollectionSection } from "@/components/sections/CollectionSection";
import { AboutSection, TechnologySection, VisitSection } from "@/components/sections/BrandSections";
import { ContactSection } from "@/components/sections/ContactSection";
import { Footer } from "@/components/sections/Footer";
import { publicConfig } from "@/lib/enquiries/config";

export default function Home() {
  return (
    <>
      {/* the opening frame is the largest paint; React hoists these into <head> */}
      <link rel="preload" as="image" href="/media/showroom/poster-opening.webp" media="(orientation: landscape)" fetchPriority="high" />
      <link rel="preload" as="image" href="/media/showroom/poster-opening-portrait.webp" media="(orientation: portrait)" fetchPriority="high" />
      <SiteNav />
      <main id="main">
        <CinematicExperience />
        <LabSection />
        <CollectionSection />
        <AboutSection />
        <TechnologySection />
        <VisitSection />
        {/* the mode and privacy link only: no secret leaves the server */}
        <ContactSection config={publicConfig()} />
      </main>
      <Footer />
    </>
  );
}
