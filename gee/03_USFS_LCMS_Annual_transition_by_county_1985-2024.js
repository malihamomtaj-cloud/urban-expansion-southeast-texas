// Annual land-use transitions to Developed land by county
// Study period: 1985–2024
//Study area:It should be renamed according to county in variable "countyNames" 
// Dataset: USFS LCMS v2024-10
// Annual transitions were calculated from all land use to developed in LCMS dataset by county
// Results are exported as a CSV file containing area in km²
// and pixel counts for each annual transition period.

// 1. Analysis settings
var countyNames = ['Harris'];

var firstYear = 1985;
var lastYear = 2024;
var analysisScale = 30;

// One 30 m × 30 m pixel equals 0.0009 km².
var pixelAreaKm2 = 0.0009;

// 2. Study area
var counties = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
)
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = counties.geometry();

Map.centerObject(studyArea, 8);

Map.addLayer(
  counties.style({
    color: '000000',
    fillColor: '00000000',
    width: 1
  }),
  {},
  'County boundary'
);

// 3. LCMS data
var lcms = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate(
    firstYear + '-01-01',
    (lastYear + 1) + '-01-01'
  )
  .filterBounds(studyArea);

// 4. Get the LCMS Land Use image for one year
function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  return ee.Image(
    lcms
      .filterDate(startDate, endDate)
      .first()
  )
    .select('Land_Use')
    .clip(studyArea);
}

// 5. Create a transition image for one year pair
// LCMS Land Use values:
//
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition values created here:
//
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No selected transition

function createTransitionImage(startYear) {

  startYear = ee.Number(startYear).toInt();

  var currentLandUse = getLandUseImage(startYear);
  var nextLandUse = getLandUseImage(startYear.add(1));

  return ee.Image(0)

    .where(
      currentLandUse.eq(1).and(nextLandUse.eq(2)),
      1
    )

    .where(
      currentLandUse.eq(3).and(nextLandUse.eq(2)),
      2
    )

    .where(
      currentLandUse.eq(5).and(nextLandUse.eq(2)),
      3
    )

    .where(
      currentLandUse.eq(4).and(nextLandUse.eq(2)),
      4
    )

    .rename('transition')
    .clip(studyArea);
}


// 6. Read a transition count from the histogram
function getCount(histogram, transitionCode) {

  return ee.Number(
    ee.Dictionary(histogram).get(
      ee.Number(transitionCode).format(),
      0
    )
  );
}

// 7. Calculate transition statistics for one year pair
function calculateAnnualTransitions(startYear) {

  startYear = ee.Number(startYear).toInt();

  var transitionImage = createTransitionImage(startYear);

  var histogramResult = transitionImage.reduceRegion({
    reducer: ee.Reducer.frequencyHistogram(),
    geometry: studyArea,
    scale: analysisScale,
    maxPixels: 1e13,
    tileScale: 4
  });

  var histogram = ee.Dictionary(
    ee.Algorithms.If(
      histogramResult.get('transition'),
      histogramResult.get('transition'),
      ee.Dictionary({})
    )
  );

  var agriculturePixels = getCount(histogram, 1);
  var forestPixels = getCount(histogram, 2);
  var rangelandPixels = getCount(histogram, 3);
  var otherPixels = getCount(histogram, 4);

  var yearPair = startYear
    .format('%d')
    .cat('-')
    .cat(startYear.add(1).format('%d'));

  return ee.Feature(null, {
    county: countyNames.join(', '),
    start_year: startYear,
    end_year: startYear.add(1),
    year_pair: yearPair,

    agriculture_to_developed_km2:
      agriculturePixels.multiply(pixelAreaKm2),

    forest_to_developed_km2:
      forestPixels.multiply(pixelAreaKm2),

    rangeland_or_pasture_to_developed_km2:
      rangelandPixels.multiply(pixelAreaKm2),

    other_to_developed_km2:
      otherPixels.multiply(pixelAreaKm2),

    agriculture_to_developed_pixels:
      agriculturePixels,

    forest_to_developed_pixels:
      forestPixels,

    rangeland_or_pasture_to_developed_pixels:
      rangelandPixels,

    other_to_developed_pixels:
      otherPixels
  });
}

// 8. Create the annual results table
var transitionYears = ee.List.sequence(
  firstYear,
  lastYear - 1
);

var annualTransitionTable = ee.FeatureCollection(
  transitionYears.map(calculateAnnualTransitions)
);

// 9. Export the results to Google Drive

var countyFileName = countyNames.join('_').replace(/ /g, '_');

Export.table.toDrive({
  collection: annualTransitionTable,

  description:
    'LCMS_Annual_Transitions_' +
    countyFileName +
    '_' +
    firstYear +
    '_' +
    lastYear,

  fileNamePrefix:
    'LCMS_Annual_Transitions_' +
    countyFileName +
    '_' +
    firstYear +
    '_' +
    lastYear,

  fileFormat: 'CSV',

  selectors: [
    'county',
    'start_year',
    'end_year',
    'year_pair',

    'agriculture_to_developed_km2',
    'forest_to_developed_km2',
    'rangeland_or_pasture_to_developed_km2',
    'other_to_developed_km2',

    'agriculture_to_developed_pixels',
    'forest_to_developed_pixels',
    'rangeland_or_pasture_to_developed_pixels',
    'other_to_developed_pixels'
  ]
});


// 10. Display one transition period on the map

var displayYear = 1985;

var displayedTransitions = createTransitionImage(displayYear)
  .selfMask();

var transitionDisplay = {
  min: 1,
  max: 4,
  palette: [
    'ff4c4c',
    '6aa84f',
    '674ea7',
    '741b47'
  ]
};

Map.addLayer(
  displayedTransitions,
  transitionDisplay,
  'Transitions ' +
    displayYear +
    '-' +
    (displayYear + 1)
);

