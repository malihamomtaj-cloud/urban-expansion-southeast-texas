// Annual land-use transitions to Developed land by county
// Study period: 1985-2024
// Study area:
// Harris, Fort Bend, Montgomery, Liberty, Chambers,
// Galveston, Brazoria, and Waller counties, Texas
// Dataset: USFS Landscape Change Monitoring System v2024-10
// Annual transitions are calculated separately for each county.
// Areas are calculated using the native 30 m LCMS equal-area projection.
// Results are exported as CSV files.

// 1. Analysis settings
var countyNames = [
  'Harris',
  'Fort Bend',
  'Montgomery',
  'Liberty',
  'Chambers',
  'Galveston',
  'Brazoria',
  'Waller'
];

var firstYear = 1985;
var lastYear = 2024;
var analysisScale = 30;
var batchSize = 5;
var pixelAreaKm2 = 0.0009;

// 2. Study area
var counties = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
)
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = counties.geometry();

// 3. Import LCMS dataset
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
    lcms.filterDate(startDate, endDate).first()
  )
    .select('Land_Use')
    .clip(studyArea);
}

// Native LCMS projection
var lcmsProjection = getLandUseImage(firstYear)
  .projection();

// 5. Create a transition image for one year pair
// LCMS Land Use values:
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition image values:
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No selected transition

function createTransitionImage(startYear) {

  startYear = ee.Number(startYear).toInt();

  var currentLandUse = getLandUseImage(startYear);
  var nextLandUse = getLandUseImage(startYear.add(1));

  return currentLandUse
    .multiply(0)
    .toByte()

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

// 6. Calculate annual transition statistics by county
function calculateAnnualTransitions(startYear) {

  startYear = ee.Number(startYear).toInt();

  // Retain only pixels that transitioned to Developed.
  var transitionImage = createTransitionImage(startYear)
    .selfMask();

  // Calculate pixel area in square kilometers.
  var areaImage = ee.Image.pixelArea()
    .divide(1000000)
    .rename('area_km2')
    .updateMask(transitionImage.mask());

  // Sum transition areas separately for each county.
  var countyStats = areaImage
    .addBands(transitionImage)
    .reduceRegions({

      collection: counties,

      reducer: ee.Reducer.sum().group({
        groupField: 1,
        groupName: 'transition'
      }),

      crs: lcmsProjection,

      scale: analysisScale,

      tileScale: 4
    });

  // Convert the grouped results into a table.
  return countyStats.map(function(feature) {

    var groups = ee.List(
      ee.Algorithms.If(
        feature.get('groups'),
        feature.get('groups'),
        ee.List([])
      )
    );

    // Assign zero area to transition categories that are absent.
    var transitionAreas = ee.Dictionary(
      groups.iterate(function(item, result) {

        item = ee.Dictionary(item);

        var transitionCode = ee.Number(
          item.get('transition')
        ).format('%d');

        return ee.Dictionary(result)
          .set(transitionCode, item.get('sum'));

      }, ee.Dictionary({
        '1': 0,
        '2': 0,
        '3': 0,
        '4': 0
      }))
    );

    var agricultureArea = ee.Number(transitionAreas.get('1'));
    var forestArea = ee.Number(transitionAreas.get('2'));
    var rangelandArea = ee.Number(transitionAreas.get('3'));
    var otherArea = ee.Number(transitionAreas.get('4'));

    var totalTransitionArea = agricultureArea
      .add(forestArea)
      .add(rangelandArea)
      .add(otherArea);

    // Area-equivalent pixel counts account for partial boundary pixels.
    var agriculturePixels = agricultureArea.divide(pixelAreaKm2);
    var forestPixels = forestArea.divide(pixelAreaKm2);
    var rangelandPixels = rangelandArea.divide(pixelAreaKm2);
    var otherPixels = otherArea.divide(pixelAreaKm2);

    var yearPair = startYear
      .format('%d')
      .cat('-')
      .cat(startYear.add(1).format('%d'));

    return ee.Feature(null, {

      county: feature.get('ADM2_NAME'),

      start_year: startYear,
      end_year: startYear.add(1),
      year_pair: yearPair,

      agriculture_to_developed_km2: agricultureArea,
      forest_to_developed_km2: forestArea,
      rangeland_or_pasture_to_developed_km2: rangelandArea,
      other_to_developed_km2: otherArea,

      agriculture_to_developed_pixels: agriculturePixels,
      forest_to_developed_pixels: forestPixels,
      rangeland_or_pasture_to_developed_pixels: rangelandPixels,
      other_to_developed_pixels: otherPixels,

      total_transition_km2: totalTransitionArea
    });
  });
}

// 7. Create and export annual county-level transition tables
// Results are exported in five-year batches.
// Each row represents one county and one annual interval.

for (var start = firstYear;
     start < lastYear;
     start += batchSize) {

  var end = Math.min(
    start + batchSize - 1,
    lastYear - 1
  );

  var transitionYears = ee.List.sequence(
    start,
    end
  );

  var annualTransitionTable = ee.FeatureCollection(
    transitionYears.map(calculateAnnualTransitions)
  ).flatten();

  var exportName =
    'LCMS_Annual_Transitions_by_County_' +
    start + '_' + (end + 1);

  Export.table.toDrive({

    collection: annualTransitionTable,

    description: exportName,

    fileNamePrefix: exportName,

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
      'other_to_developed_pixels',

      'total_transition_km2'
    ]
  });
}
