import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { TrendingUp, Shield, BarChart3, MessageSquare } from "lucide-react";
import Navbar from "@/components/Navbar";
import heroBg from "@/assets/hero-bg.jpg";
import { useLanguage } from "@/contexts/LanguageContext";

const Landing = () => {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen">
      <Navbar />
      
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-hero py-20">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `url(${heroBg})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="container relative mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-5xl font-bold mb-6 bg-gradient-primary bg-clip-text text-transparent">
              {t.landing.heroTitle}
            </h1>
            <p className="text-xl text-muted-foreground mb-8">
              {t.landing.heroSubtitle}
            </p>
            <Link to="/auth">
              <Button size="lg" className="shadow-glow">
                {t.landing.getStartedFree}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">
            {t.landing.featuresTitle}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            <FeatureCard
              icon={TrendingUp}
              title={t.landing.marketOverviewTitle}
              description={t.landing.marketOverviewDesc}
            />
            <FeatureCard
              icon={Shield}
              title={t.landing.portfolioTitle}
              description={t.landing.portfolioDesc}
            />
            <FeatureCard
              icon={BarChart3}
              title={t.landing.transactionsTitle}
              description={t.landing.transactionsDesc}
            />
            <FeatureCard
              icon={MessageSquare}
              title={t.landing.analyticsTitle}
              description={t.landing.analyticsDesc}
            />
          </div>
        </div>
      </section>
    </div>
  );
};

const FeatureCard = ({ icon: Icon, title, description }: any) => (
  <div className="p-6 rounded-lg bg-card border border-border hover:shadow-lg transition-smooth">
    <Icon className="h-12 w-12 text-accent mb-4" />
    <h3 className="text-xl font-semibold mb-2">{title}</h3>
    <p className="text-muted-foreground">{description}</p>
  </div>
);

export default Landing;
