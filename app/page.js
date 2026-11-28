import SpaceTecHub from './SpaceTecHub';
import { supabase } from './supabase';
import { getHomepageApod } from './lib/apod';
export const dynamic = 'force-dynamic';
export default async function Home() {
  // These three don't depend on each other, so run them concurrently: the
  // page shell ships as soon as the slowest finishes rather than the sum.
  // APOD: getHomepageApod() does live NASA fetch -> validation -> archive
  // save, and falls back to today's saved / most recent saved APOD (see
  // app/lib/apod.js). It resolves to null only when nothing valid exists.
  const [apodResult, launchesResult, weatherResult] = await Promise.allSettled([
    getHomepageApod(),
    supabase.from('launches').select('*').order('net', { ascending: true }),
    supabase.from('weather').select('*'),
  ]);

  let apodData = null;
  if (apodResult.status === 'fulfilled') {
    apodData = apodResult.value;
  } else {
    console.error('APOD Fetch Error:', apodResult.reason);
  }

  let upcomingLaunches = [];
  if (launchesResult.status === 'fulfilled') {
    const { data, error } = launchesResult.value;
    if (error) {
      console.error('Supabase Launch Fetch Error:', error);
    } else {
      upcomingLaunches = data || [];
    }
  } else {
    console.error('Database Fetch Error:', launchesResult.reason);
  }

  let padWeather = [];
  if (weatherResult.status === 'fulfilled') {
    const { data, error } = weatherResult.value;
    if (error) {
      console.error('Supabase Weather Fetch Error:', error);
    } else {
      padWeather = data || [];
    }
  } else {
    console.error('Weather Database Fetch Error:', weatherResult.reason);
  }

  return <SpaceTecHub apodData={apodData} upcomingLaunches={upcomingLaunches} padWeather={padWeather} />;
}
