import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Edit2, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { formatCurrency, Currency } from "@/lib/currency";
import { useLanguage } from "@/contexts/LanguageContext";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek } from "date-fns";
import { enUS, fr, zhCN } from "date-fns/locale";

interface Event {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_type: string;
  color: string;
}

interface Transaction {
  id: string;
  type: string;
  amount: number;
  asset_symbol?: string;
  transaction_date: string;
  account_id: string;
}

interface CalendarDay {
  date: Date;
  events: Event[];
  transactions: Transaction[];
  isCurrentMonth: boolean;
}

const Calendar = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  
  const getDateFnsLocale = () => {
    switch (language) {
      case 'fr':
        return fr;
      case 'zh':
        return zhCN;
      default:
        return enUS;
    }
  };

  const getDateFormat = () => {
    switch (language) {
      case 'zh':
        return "yyyy年M月";
      default:
        return "MMMM yyyy";
    }
  };
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<Event[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Array<{id: string; currency: string}>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    color: "#3b82f6",
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      fetchData();
    };
    checkAuth();
  }, [navigate, currentDate]);

  const fetchData = async () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);

    // Fetch accounts for currency lookup
    const { data: accountsData } = await supabase
      .from("accounts")
      .select("id, currency");
    
    setAccounts(accountsData || []);

    // Fetch events
    const { data: eventsData } = await supabase
      .from("events")
      .select("*")
      .gte("event_date", monthStart.toISOString().split('T')[0])
      .lte("event_date", monthEnd.toISOString().split('T')[0])
      .order("event_date", { ascending: true });

    // Fetch transactions
    const { data: transactionsData } = await supabase
      .from("transactions")
      .select("id, type, amount, asset_symbol, transaction_date, account_id")
      .gte("transaction_date", monthStart.toISOString())
      .lte("transaction_date", monthEnd.toISOString())
      .order("transaction_date", { ascending: true });

    setEvents(eventsData || []);
    setTransactions(transactionsData || []);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (editingEvent) {
      const { error } = await supabase
        .from("events")
        .update({
          title: formData.title,
          description: formData.description,
          color: formData.color,
        })
        .eq("id", editingEvent.id);

      if (error) {
        toast.error(t.calendar.toasts.updateError);
      } else {
        toast.success(t.calendar.toasts.updateSuccess);
        fetchData();
        setOpen(false);
        resetForm();
      }
    } else {
      const { error } = await supabase.from("events").insert({
        user_id: user.id,
        title: formData.title,
        description: formData.description,
        event_date: format(selectedDate, "yyyy-MM-dd"),
        color: formData.color,
      });

      if (error) {
        toast.error(t.calendar.toasts.createError);
      } else {
        toast.success(t.calendar.toasts.createSuccess);
        fetchData();
        setOpen(false);
        resetForm();
      }
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("events").delete().eq("id", id);

    if (error) {
      toast.error(t.calendar.toasts.deleteError);
    } else {
      toast.success(t.calendar.toasts.deleteSuccess);
      fetchData();
    }
  };

  const resetForm = () => {
    setFormData({ title: "", description: "", color: "#3b82f6" });
    setEditingEvent(null);
  };

  const openEditDialog = (event: Event) => {
    setEditingEvent(event);
    setFormData({
      title: event.title,
      description: event.description,
      color: event.color,
    });
    setOpen(true);
  };

  const openNewEventDialog = (date: Date) => {
    setSelectedDate(date);
    resetForm();
    setOpen(true);
  };

  const getCalendarDays = (): CalendarDay[] => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);

    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    return days.map(date => ({
      date,
      events: events.filter(event => isSameDay(new Date(event.event_date), date)),
      transactions: transactions.filter(transaction => 
        isSameDay(new Date(transaction.transaction_date), date)
      ),
      isCurrentMonth: date >= monthStart && date <= monthEnd,
    }));
  };

  const previousMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  const calendarDays = getCalendarDays();
  const weekDays = [
    t.calendar.weekDays.sun,
    t.calendar.weekDays.mon,
    t.calendar.weekDays.tue,
    t.calendar.weekDays.wed,
    t.calendar.weekDays.thu,
    t.calendar.weekDays.fri,
    t.calendar.weekDays.sat,
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">{t.calendar.title}</h1>
        </div>

        {/* Calendar Header */}
        <div className="bg-card rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-semibold">
              {format(currentDate, getDateFormat(), { locale: getDateFnsLocale() })}
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" onClick={previousMonth}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" onClick={() => setCurrentDate(new Date())}>
                {t.calendar.today}
              </Button>
              <Button variant="outline" size="icon" onClick={nextMonth}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden">
            {/* Week day headers */}
            {weekDays.map(day => (
              <div key={day} className="bg-muted p-2 text-center font-semibold text-sm">
                {day}
              </div>
            ))}

            {/* Calendar days */}
            {calendarDays.map((day, index) => (
              <div
                key={index}
                className={`bg-card min-h-[120px] p-2 ${
                  !day.isCurrentMonth ? "opacity-40" : ""
                } ${isSameDay(day.date, new Date()) ? "bg-primary/5" : ""}`}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className={`text-sm font-medium ${
                    isSameDay(day.date, new Date()) ? "text-primary" : ""
                  }`}>
                    {format(day.date, "d")}
                  </span>
                  {day.isCurrentMonth && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => openNewEventDialog(day.date)}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  )}
                </div>

                {/* Events */}
                <div className="space-y-1">
                  {day.events.map(event => (
                    <div
                      key={event.id}
                      className="text-xs p-1 rounded cursor-pointer hover:opacity-80 group relative"
                      style={{ backgroundColor: event.color + "40", borderLeft: `3px solid ${event.color}` }}
                    >
                      <div className="flex justify-between items-start gap-1">
                        <span className="truncate flex-1" title={event.title}>
                          {event.title}
                        </span>
                        <div className="hidden group-hover:flex gap-0.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditDialog(event);
                            }}
                            className="p-0.5 hover:bg-background rounded"
                          >
                            <Edit2 className="h-3 w-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(event.id);
                            }}
                            className="p-0.5 hover:bg-background rounded"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Transactions */}
                  {day.transactions.slice(0, 2).map(transaction => (
                    <div
                      key={transaction.id}
                      className="text-xs p-1 rounded bg-accent/40 border-l-3"
                      style={{ borderLeftColor: "hsl(var(--accent))" }}
                    >
                      <span className="truncate">
                        {transaction.asset_symbol || transaction.type} {(() => {
                          const account = accounts.find(a => a.id === transaction.account_id);
                          const currency = (account?.currency || 'USD') as Currency;
                          return formatCurrency(transaction.amount, currency);
                        })()}
                      </span>
                    </div>
                  ))}
                  {day.transactions.length > 2 && (
                    <div className="text-xs text-muted-foreground">
                      +{day.transactions.length - 2} {t.calendar.more}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Event Dialog */}
        <Dialog open={open} onOpenChange={(isOpen) => {
          setOpen(isOpen);
          if (!isOpen) resetForm();
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingEvent ? t.calendar.editEvent : `${t.calendar.newEvent} - ${format(selectedDate, "MMM d, yyyy")}`}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">{t.calendar.eventTitle}</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  placeholder={t.calendar.eventTitlePlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">{t.calendar.eventDescription}</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder={t.calendar.eventDescriptionPlaceholder}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="color">{t.calendar.eventColor}</Label>
                <div className="flex gap-2">
                  <Input
                    id="color"
                    type="color"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    className="w-20 h-10"
                  />
                  <Input
                    type="text"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    placeholder="#3b82f6"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full">
                {editingEvent ? t.calendar.updateEvent : t.calendar.createEvent}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default Calendar;
