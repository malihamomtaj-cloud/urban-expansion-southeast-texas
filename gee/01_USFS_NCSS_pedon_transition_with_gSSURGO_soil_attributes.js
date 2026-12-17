// NCSS pedon and adjacent-pixel land-use transitions, 1985–2024
// Study area: Eight counties surrounding Houston, Texas
// Land-use data: USFS LCMS v2024-10
// NCSS pedon data from NCSS lab data mart 
// SSURGO soil attributes from SSURGO database
// The script identifies NCSS pedons located on pixels that
// changed to Developed and changed pixels within 30 m of each
// pedon. gSSURGO map-unit attributes are added to each result for soil information
// The transition-year slider runs from 1986 to 2024 (1986 represents the 1985–1986 transition).

// Input data


var lcmsCollection =
  'USFS/GTAC/LCMS/v2024-10'; 

var countyDataset =
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2';

var SSURGO_ASSET =
  'projects/ee-malihamomtaj/assets/mukey_musym_soil_order';
  
// 1. Analysis settings
var firstTransitionYear = 1986;
var lastTransitionYear = 2024;
var analysisScale = 30;
var neighborDistance = 30;

//Study area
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

// 2. Input data
//NCSS soil sampling points 
var pedons = ee.FeatureCollection(
  'projects/ee-malihamomtaj/assets/NCSS_pedon_with_sampling_year_pb'
);

var counties = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
)
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = counties.geometry();

//SSURGO data of NCSS pedon in study area
var soilMapUnits = ee.FeatureCollection(
  'projects/ee-malihamomtaj/assets/mukey_musym_soil_order'
)
  .filterBounds(studyArea)
  .map(function(feature) {
    return feature
      .intersection(studyArea, ee.ErrorMargin(1))
      .set({
        MUNAME: feature.get('muname'),
        TAXORDER: feature.get('taxorder')
      });
  });

var lcms = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate('1985-01-01', '2025-01-01')
  .filterBounds(studyArea);

Map.centerObject(studyArea, 8);

// 3. Transition classes
// LCMS Land Use values:
//
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition values created for this analysis:
//
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No selected transition

var transitionLabels = [
  'Agriculture to Developed',
  'Forest to Developed',
  'Rangeland or Pasture to Developed',
  'Other to Developed'
];

var transitionColors = [
  '#ff4c4c',
  '#6aa84f',
  '#674ea7',
  '#741b47'
];

var transitionColorLookup = ee.Dictionary({
  '1': transitionColors[0],
  '2': transitionColors[1],
  '3': transitionColors[2],
  '4': transitionColors[3]
});

var transitionDisplay = {
  min: 1,
  max: 4,
  palette: transitionColors
};


// 4. Map visualization
var allPedonSymbols = pedons.style({
  color: 'FFD700',
  pointSize: 6,
  pointShape: 'circle'
});

var soilMapUnitLines = soilMapUnits.style({
  color: 'B5B867',
  fillColor: '00000000',
  width: 1
});

var countyLines = counties.style({
  color: '000000',
  fillColor: '00000000',
  width: 1
});

var studyAreaBase = ee.Image.constant(1)
  .clip(studyArea)
  .visualize({
    min: 1,
    max: 1,
    palette: ['FFFFFF']
  });


// 5. Get the LCMS Land Use image for one year

function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  var annualImage = lcms
    .filterDate(startDate, endDate)
    .first();

  return ee.Image(annualImage)
    .select('Land_Use')
    .clip(studyArea);
}


var nativeProjection = getLandUseImage(1985).projection();
var nativePixelCoordinates = ee.Image.pixelCoordinates(nativeProjection)
  .rename(['pixel_x', 'pixel_y']);

var analysisPedons = pedons
  .filterBounds(studyArea)
  .filter(ee.Filter.notNull(['upedonid', 'Yearlabel']))
  .map(function(pedon) {
    var xy = pedon.geometry().transform('EPSG:4326', 1).coordinates();
    var rawYear = pedon.get('Yearlabel');
    var samplingYear = ee.Number(ee.Algorithms.If(
      ee.Algorithms.IsEqual(ee.Algorithms.ObjectType(rawYear), 'String'),
      ee.Number.parse(ee.String(rawYear)), rawYear
    )).toInt();
    return pedon.set({
      recordKey: pedon.id(),
      samplingYear: samplingYear,
      pedonLongitude: xy.get(0),
      pedonLatitude: xy.get(1)
    });
  });

analysisPedons = nativePixelCoordinates.sampleRegions({
  collection: analysisPedons,
  projection: nativeProjection,
  geometries: true,
  tileScale: 4
}).map(function(pedon) {
  return pedon.set({
    directPixelX: pedon.get('pixel_x'),
    directPixelY: pedon.get('pixel_y')
  }).setGeometry(ee.Geometry.Point([
    pedon.get('pedonLongitude'), pedon.get('pedonLatitude')
  ]));
});

// 6. Create a transition image for one year pair

function createTransitionImage(transitionYear) {

  transitionYear = ee.Number(transitionYear).toInt();

  var previousYear = transitionYear.subtract(1);

  var previousLandUse = getLandUseImage(previousYear);
  var currentLandUse = getLandUseImage(transitionYear);

  return currentLandUse.multiply(0).toByte()

    .where(
      previousLandUse.eq(1).and(currentLandUse.eq(2)),
      1
    )

    .where(
      previousLandUse.eq(3).and(currentLandUse.eq(2)),
      2
    )

    .where(
      previousLandUse.eq(5).and(currentLandUse.eq(2)),
      3
    )

    .where(
      previousLandUse.eq(4).and(currentLandUse.eq(2)),
      4
    )

    .updateMask(previousLandUse.mask())
    .updateMask(currentLandUse.mask())
    .rename('transition')
    .clip(studyArea);
}


// 7. Add SSURGO attributes

function addSoilAttributes(feature) {

  feature = ee.Feature(feature);

  var matchingSoilUnits = soilMapUnits.filterBounds(
    feature.geometry()
  );

  var soilUnit = ee.Feature(matchingSoilUnits.first());
  var soilUnitFound = matchingSoilUnits.size().gt(0);

  return feature.set({
    AREASYMBOL: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('AREASYMBOL'),
      null
    ),

    MUSYM: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUSYM'),
      null
    ),

    MUKEY: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUKEY'),
      null
    ),

    MUNAME: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUNAME'),
      null
    ),

    TAXORDER: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('TAXORDER'),
      null
    )
  });
}


// 8. Add a map symbol based on transition type

function addTransitionStyle(feature, pointSize, pointShape) {

  feature = ee.Feature(feature);

  var transitionCode = ee.Number(
    feature.get('transition')
  ).toInt();

  var transitionColor = transitionColorLookup.get(
    transitionCode.format()
  );

  return feature.set('style', {
    color: transitionColor,
    pointSize: pointSize,
    pointShape: pointShape
  });
}


// 9. Find pedons located on changed pixels

function findChangedPedons(transitionImage, transitionYear) {

  return transitionImage
    .sampleRegions({
      collection: analysisPedons.filter(ee.Filter.lt('samplingYear', transitionYear)),
      projection: nativeProjection,
      scale: analysisScale,
      geometries: true,
      tileScale: 4
    })
    .filter(ee.Filter.gt('transition', 0))
    .map(function(feature) {
      return feature.set({
        transitionYear: transitionYear
      });
    })
    .map(addSoilAttributes);
}

// 10. Find changed pixels near pedons
function findAdjacentTransitions(transitionImage, transitionYear) {

  var emptyCollection = ee.FeatureCollection([]);

  var adjacentPixels = analysisPedons
    .filter(ee.Filter.lt('samplingYear', transitionYear)).iterate(
    function(pedon, accumulatedResults) {

      pedon = ee.Feature(pedon);

      accumulatedResults = ee.FeatureCollection(
        accumulatedResults
      );

      var searchArea = pedon
        .geometry()
        .buffer(neighborDistance);

      var sampledPixels = transitionImage
        .addBands(nativePixelCoordinates)
        .sample({
          region: searchArea,
          projection: nativeProjection,
          scale: analysisScale,
          geometries: true,
          tileScale: 4
        })
        .filter(ee.Filter.gt('transition', 0))
        .filter(ee.Filter.or(
          ee.Filter.neq('pixel_x', pedon.get('directPixelX')),
          ee.Filter.neq('pixel_y', pedon.get('directPixelY'))
        ))
        .map(function(pixel) {
          return pixel.set({
            upedonid: pedon.get('upedonid'),
            Yearlabel: pedon.get('Yearlabel'),
            samplingYear: pedon.get('samplingYear'),
            recordKey: pedon.get('recordKey'),
            pedonLongitude: pedon.get('pedonLongitude'),
            pedonLatitude: pedon.get('pedonLatitude'),
            distanceFromPedon_m: pixel.geometry().distance(pedon.geometry(), 1),
            transitionYear: transitionYear
          });
        });

      return accumulatedResults.merge(sampledPixels);

    },
    emptyCollection
  );

  return ee.FeatureCollection(adjacentPixels)
    .filter(ee.Filter.lte('distanceFromPedon_m', neighborDistance))
    .map(addSoilAttributes);
}


// 11. Print changed pedons

function printChangedPedons(
  changedPedons,
  transitionYear
) {

  changedPedons.evaluate(function(result) {

    print('Changed Points for Year:');
    print(transitionYear);

    if (
      !result ||
      !result.features ||
      result.features.length === 0
    ) {
      print(
        'No changed pedon points found for year ' +
        transitionYear
      );
      return;
    }

    result.features.forEach(function(feature) {

      var properties = feature.properties;
      var transitionCode = properties.transition;

      var transitionName =
        transitionLabels[transitionCode - 1];

      print(
        'Pedon ID: ' +
        properties.upedonid + '\n' +

        'Sample Year: ' +
        properties.Yearlabel + '\n' +

        'Transition Year: ' +
        transitionYear + '\n' +

        'Type: ' +
        transitionName + '\n' +

        'MUSYM: ' +
        properties.MUSYM + '\n' +

        'AREASYMBOL: ' +
        properties.AREASYMBOL + '\n' +

        'MAPUNITKEY: ' +
        properties.MUKEY + '\n' +

        'MUNAME: ' +
        properties.MUNAME + '\n' +

        'TAXORDER: ' +
        properties.TAXORDER + '\n' +

        'Coordinates: ' +
        feature.geometry.coordinates
      );
    });
  });
}


// 12. Print changed adjacent pixels
function printAdjacentTransitions(
  adjacentTransitions,
  transitionYear
) {

  adjacentTransitions.evaluate(function(result) {

    print('Adjacent (Neighbor) Pixels for Year:');
    print(transitionYear);

    if (
      !result ||
      !result.features ||
      result.features.length === 0
    ) {
      print(
        'No changed neighboring pixels found for year ' +
        transitionYear
      );
      return;
    }

    result.features.forEach(function(feature) {

      var properties = feature.properties;
      var transitionCode = properties.transition;

      var transitionName =
        transitionLabels[transitionCode - 1];

      print(
        'Pedon ID: ' +
        properties.upedonid + '\n' +

        'Sample Year: ' +
        properties.Yearlabel + '\n' +

        'Transition Year: ' +
        transitionYear + '\n' +

        'Type: ' +
        transitionName + '\n' +

        'MUSYM: ' +
        properties.MUSYM + '\n' +

        'AREASYMBOL: ' +
        properties.AREASYMBOL + '\n' +

        'MAPUNITKEY: ' +
        properties.MUKEY + '\n' +

        'MUNAME: ' +
        properties.MUNAME + '\n' +

        'TAXORDER: ' +
        properties.TAXORDER + '\n' +

        'Coordinates: ' +
        feature.geometry.coordinates
      );
    });
  });
}

// 13. Display one transition year
var displayedYearLabel = ui.Label({
  value: '',
  style: {
    fontWeight: 'bold',
    fontSize: '15px',
    margin: '0 0 5px 0'
  }
});

function displayTransitionYear(transitionYear) {

  transitionYear = Math.round(transitionYear);

  var previousYear = transitionYear - 1;

  var transitionImage = createTransitionImage(
    transitionYear
  );

  var displayedTransitions = transitionImage.selfMask();

  var changedPedons = findChangedPedons(
    transitionImage,
    transitionYear
  );

  var adjacentTransitions = findAdjacentTransitions(
    transitionImage,
    transitionYear
  );

  var changedPedonSymbols = changedPedons
    .map(function(feature) {
      return addTransitionStyle(
        feature,
        7,
        'square'
      );
    })
    .style({
      styleProperty: 'style',
      neighborhood: 8
    });

  var adjacentPixelSymbols = adjacentTransitions
    .map(function(feature) {
      return addTransitionStyle(
        feature,
        7,
        'square'
      );
    })
    .style({
      styleProperty: 'style',
      neighborhood: 8
    });

  Map.layers().reset();
Map.addLayer(
  studyAreaBase,
  {},
  'Study area',
  true
);



  Map.addLayer(
    displayedTransitions,
    transitionDisplay,
    'Land-use transitions ' +
      previousYear +
      '-' +
      transitionYear
  );

  Map.addLayer(
    soilMapUnitLines,
    {},
    'SSURGO map units',
    false
  );

  Map.addLayer(
    allPedonSymbols,
    {},
    'All NCSS pedons'
  );

  Map.addLayer(
    changedPedonSymbols,
    {},
    'Changed pedons'
  );

  Map.addLayer(
    adjacentPixelSymbols,
    {},
    'Changed adjacent pixels'
  );

  Map.addLayer(
    countyLines,
    {},
    'County boundaries'
  );

  displayedYearLabel.setValue(
    'Displayed transition period: ' +
    previousYear +
    '-' +
    transitionYear
  );

  printChangedPedons(
    changedPedons,
    transitionYear
  );

  printAdjacentTransitions(
    adjacentTransitions,
    transitionYear
  );
}

// 14. Year slider
var yearSlider = ui.Slider({
  min: firstTransitionYear,
  max: lastTransitionYear,
  value: firstTransitionYear,
  step: 1,

  style: {
    width: '400px'
  },

  onChange: function(transitionYear) {
    displayTransitionYear(
      Math.round(transitionYear)
    );
  }
});

var sliderPanel = ui.Panel({
  widgets: [
    displayedYearLabel,

    ui.Label({
      value: 'Select the transition year'
    }),

    yearSlider
  ],

  style: {
    position: 'top-center',
    padding: '8px 12px',
    backgroundColor: 'FFFFFF'
  }
});

Map.add(sliderPanel);

// 15. Legend
function addLegend() {

  var legend = ui.Panel({
    style: {
      position: 'bottom-right',
      padding: '8px 12px',
      backgroundColor: 'FFFFFF'
    }
  });

  legend.add(
    ui.Label({
      value: 'Land-use transitions',
      style: {
        fontWeight: 'bold',
        fontSize: '14px',
        margin: '0 0 6px 0'
      }
    })
  );

  for (
    var i = 0;
    i < transitionLabels.length;
    i++
  ) {

    var colorBox = ui.Label({
      style: {
        backgroundColor: transitionColors[i],
        padding: '8px',
        margin: '0 6px 4px 0'
      }
    });

    var transitionLabel = ui.Label({
      value: transitionLabels[i],
      style: {
        margin: '0 0 4px 0'
      }
    });

    var legendRow = ui.Panel({
      widgets: [
        colorBox,
        transitionLabel
      ],

      layout: ui.Panel.Layout.Flow(
        'horizontal'
      )
    });

    legend.add(legendRow);
  }

  Map.add(legend);
}

addLegend();

// 16. Display the first year pair
displayTransitionYear(firstTransitionYear);


// 17. Export post-sampling transitions, 1985–2024

var transitionStack = createTransitionImage(firstTransitionYear)
  .unmask(0).rename('T' + firstTransitionYear);

for (var year = firstTransitionYear + 1; year <= lastTransitionYear; year++) {
  transitionStack = transitionStack.addBands(
    createTransitionImage(year).unmask(0).rename('T' + year)
  );
}

transitionStack = transitionStack.addBands(nativePixelCoordinates);

var exportProperties = [
  'recordKey', 'upedonid', 'Yearlabel', 'samplingYear',
  'pedonLongitude', 'pedonLatitude', 'directPixelX', 'directPixelY'
];

var directSamples = transitionStack.sampleRegions({
  collection: analysisPedons,
  properties: exportProperties,
  projection: nativeProjection,
  geometries: true,
  tileScale: 4
});

var pedonBuffers = analysisPedons.map(function(pedon) {
  return ee.Feature(
    pedon.geometry().buffer(neighborDistance),
    pedon.toDictionary(exportProperties)
  );
});

var adjacentSamples = transitionStack.sampleRegions({
  collection: pedonBuffers,
  properties: exportProperties,
  projection: nativeProjection,
  geometries: true,
  tileScale: 4
}).map(function(pixel) {
  var pedonPoint = ee.Geometry.Point([
    pixel.get('pedonLongitude'), pixel.get('pedonLatitude')
  ]);
  var isDirectPixel = ee.Number(pixel.get('pixel_x'))
    .eq(ee.Number(pixel.get('directPixelX')))
    .and(ee.Number(pixel.get('pixel_y'))
      .eq(ee.Number(pixel.get('directPixelY'))));
  return pixel.set({
    isDirectPixel: isDirectPixel,
    distanceFromPedon_m: pixel.geometry().distance(pedonPoint, 1)
  });
})
  .filter(ee.Filter.eq('isDirectPixel', 0))
  .filter(ee.Filter.lte('distanceFromPedon_m', neighborDistance));

function collectTransitionEvents(samples) {
  var years = ee.List.sequence(firstTransitionYear, lastTransitionYear);
  return ee.FeatureCollection(years.map(function(year) {
    year = ee.Number(year).toInt();
    var band = ee.String('T').cat(year.format('%d'));
    return samples
      .filter(ee.Filter.lt('samplingYear', year))
      .filter(ee.Filter.gt(band, 0))
      .map(function(feature) {
        return feature.set({
          transitionYear: year,
          transition: feature.get(band)
        });
      });
  })).flatten();
}

var directEvents = collectTransitionEvents(directSamples);
var adjacentEvents = collectTransitionEvents(adjacentSamples);

var directKeys = directEvents.aggregate_array('recordKey').distinct();
var adjacentKeys = adjacentEvents.aggregate_array('recordKey').distinct();

var shortTransitionLabels = ee.Dictionary({
  '1': 'A to D',
  '2': 'F to D',
  '3': 'R/P to D',
  '4': 'O to D'
});

function appendixRow(feature) {
  feature = ee.Feature(feature);
  var pedonPoint = ee.Geometry.Point([
    feature.get('pedonLongitude'), feature.get('pedonLatitude')
  ]);
  var pixelPoint = feature.geometry();
  var pixelXY = pixelPoint.transform('EPSG:4326', 1).coordinates();
  var county = counties.filterBounds(pedonPoint);
  var year = ee.Number(feature.get('transitionYear'));
  var code = ee.Number(feature.get('transition')).toInt();
  var key = feature.get('recordKey');
  var both = ee.Algorithms.If(directKeys.contains(key),
    adjacentKeys.contains(key), false);

  return addSoilAttributes(ee.Feature(pixelPoint, {
    Upedonid: feature.get('upedonid'),
    'Sampling Year': feature.get('samplingYear'),
    'Land Use change year': year,
    'Land Use change type': shortTransitionLabels.get(code.format('%d')),
    Longitude: pixelXY.get(0),
    Latitude: pixelXY.get(1),
    County: county.aggregate_first('ADM2_NAME'),
    Priority: ee.Algorithms.If(both, '*', ''),
    pedonLongitude: feature.get('pedonLongitude'),
    pedonLatitude: feature.get('pedonLatitude'),
    pixelLongitude: pixelXY.get(0),
    pixelLatitude: pixelXY.get(1),
    sortKey: year.format('%04d').cat('_')
      .cat(ee.String(feature.get('upedonid')))
  }));
}

function numberRows(collection) {
  collection = collection.sort('sortKey');
  var n = collection.size();
  var rows = collection.toList(n);
  return ee.FeatureCollection(
    ee.List.sequence(1, n.max(1)).slice(0, n).map(function(i) {
      i = ee.Number(i);
      return ee.Feature(rows.get(i.subtract(1))).set('Sampling Point #', i);
    })
  );
}

var directTable = numberRows(directEvents.map(function(feature) {
  return appendixRow(feature);
}));

var adjacentTable = numberRows(adjacentEvents.map(function(feature) {
  return appendixRow(feature);
}));

var appendixColumns = [
  'Sampling Point #', 'Upedonid', 'Sampling Year',
  'Land Use change year', 'Land Use change type',
  'Longitude', 'Latitude', 'MUSYM', 'MUKEY', 'MUNAME',
  'TAXORDER', 'County', 'Priority', 'AREASYMBOL',
  'pedonLongitude', 'pedonLatitude', 'pixelLongitude', 'pixelLatitude'
];

Export.table.toDrive({
  collection: directTable,
  description: 'NCSS_sampling_points_change_Direct_1985_2024',
  folder: 'NCSS_sampling_points_change_after_sampling',
  fileFormat: 'CSV',
  selectors: appendixColumns
});

Export.table.toDrive({
  collection: adjacentTable,
  description: 'NCSS_sampling_points_change_Adjacent_1985_2024',
  folder: 'NCSS_sampling_points_change_after_sampling',
  fileFormat: 'CSV',
  selectors: appendixColumns
});
